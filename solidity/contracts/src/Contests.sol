// SPDX-License-Identifier: MIT
// Compatible with OpenZeppelin Contracts ^5.0.0
pragma solidity ^0.8.22;

import {SafeERC20, IERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IERC721Receiver} from "@openzeppelin/contracts/token/ERC721/IERC721Receiver.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {ConfirmedOwner} from "@chainlink/contracts/src/v0.8/shared/access/ConfirmedOwner.sol";
import {GameScoreOracle} from "./GameScoreOracle.sol";
import {Boxes} from "./Boxes.sol";
import {ContestsManager} from "./ContestsManager.sol";
import {IContestTypes} from "./IContestTypes.sol";
import {RandomNumbers} from "./RandomNumbers.sol";
import {IPayoutStrategy} from "./IPayoutStrategy.sol";

contract Contests is ConfirmedOwner, IERC721Receiver, ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint256 public nextTokenId;

    // contest counter
    uint256 public contestIdCounter;

    // the first contest id issued by this deployment. A redeployment that shares
    // a Boxes collection starts after the ids that collection already holds.
    uint256 public immutable firstContestId;

    // true once the treasury fee for a contest has been sent
    mapping (uint256 contestId => bool paid) public treasuryFeePaid;

    // payout strategies that contest creators may choose (owner managed)
    mapping (address strategy => bool approved) public approvedStrategies;

    // payouts that could not be delivered, claimable with withdrawOwed
    mapping (address account => mapping (address currency => uint256 amount)) public owed;

    // quarter payouts already made, used by Boxes metadata
    mapping (uint256 contestId => mapping (uint8 quarter => bool paid)) public quarterPaid;

    // lifecycle timestamps
    mapping (uint256 contestId => uint256 timestamp) public randomValuesRequestedAt;
    mapping (uint256 contestId => uint256 timestamp) public randomValuesAssignedAt;

    // true while a fill has been seen and not undone by a release; used so the
    // claim that fills a grid requests numbers once
    mapping (uint256 contestId => bool filled) public gridFilled;

    // last time a contest was reopened after a stuck numbers request
    mapping (uint256 contestId => uint256 timestamp) public reopenedAt;

    mapping (uint256 contestId => bool) public cancelled;
    event ContestCancelled(uint256 indexed contestId, uint256 remaining);

    // set once a contest whose game never produced a payout switches to refunds
    mapping (uint256 contestId => bool refunding) public refundMode;

    mapping (uint256 gameId => uint64 kickoff) public gameKickoff;

    // unsold-share rounding remainder already swept to the treasury
    mapping (uint256 contestId => bool swept) public unsoldRemainderSwept;

    // games that have at least one contest; score requests are limited to these
    mapping (uint256 gameId => bool active) public gameHasContest;

    // winnings that landed on unsold boxes, shared by the boxes sold at lock
    mapping (uint256 contestId => uint256 amount) public unsoldWinnings;
    mapping (uint256 contestId => uint256 count) public soldBoxesAtLock;
    mapping (uint256 tokenId => uint256 amount) public unsoldShareClaimed;

    // if numbers are requested but not assigned within this time, anyone can
    // reopen the contest so refunds work again
    uint256 public constant RANDOMNESS_TIMEOUT = 1 hours;
    // after a reopen, numbers cannot be requested again for this long, so
    // holders get a real window to release their boxes
    uint256 public constant REOPEN_GRACE = 1 hours;
    uint256 public constant RESULT_TIMEOUT = 30 days;

    // same limits ContestsManager applies when a title or description is edited
    uint256 public constant MAX_TITLE_LENGTH = 100;
    uint256 public constant MAX_DESCRIPTION_LENGTH = 500;

    // ETH set aside to pay for the automatic numbers request when a grid fills
    uint256 public randomnessFund;

    // oracle request parameters used by the score passthroughs (owner managed)
    uint64 public oracleSubscriptionId;
    uint32 public oracleGasLimit;
    bytes32 public oracleJobId;

    // a list of all contests created
    mapping (uint256 contestId => IContestTypes.Contest contest) internal contests;

    // a list of all contests created by the user
    mapping (address creator => uint256[] contestId) public contestsByUser;

    // the number of boxes on a grid
    uint256 private constant NUM_BOXES_IN_CONTEST = 100;

    // box prices above this are rejected so price arithmetic cannot reach
    // "transfer entire balance" sentinels such as type(uint256).max
    uint256 public constant MAX_BOX_COST = type(uint128).max;

    // Treasury Address
    address public treasury;

    // Game Score Oracle
    GameScoreOracle public gameScoreOracle;

    // Contest Manager
    ContestsManager public contestsManager;

    // Box NFT
    Boxes public boxes;

    // RandomNumbers contract
    RandomNumbers public randomNumbers;

    // default row and columns
    uint8[] private defaultScores = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

    // treasury fee is set at 2%
    uint256 public constant TREASURY_FEE = 20;
    // denominator for fees and payouts
    uint256 public constant PERCENT_DENOMINATOR = 1000;

    ////////////////////////////////////
    ///////////    EVENTS    ///////////
    ////////////////////////////////////
    event ContestCreated(uint256 indexed contestId, address indexed creator); // someone made a new contest
    event ScoresAssigned(uint256 indexed contestId); // rows and cols were assigned values via the random values from chainlink
    event ScoresRequested(uint256 indexed contestId); // someone requested random numbers for their rows and cols
    event BoxClaimed(uint256 contestId, uint256 tokenId); // someone claimed a box
    event BoxReleased(uint256 indexed contestId, uint256 indexed tokenId, address indexed owner, uint256 refund); // a box was given up for a refund before numbers were assigned
    event PayoutOwed(address indexed account, address indexed currency, uint256 amount); // a payout could not be delivered and was credited instead
    event OwedWithdrawn(address indexed account, address indexed currency, address to, uint256 amount);
    event StrategyApprovalSet(address indexed strategy, bool approved);
    event ContestReopened(uint256 indexed contestId);
    event RandomnessFunded(address indexed from, uint256 amount);
    event RefundModeStarted(uint256 indexed contestId);
    event GameKickoffSet(uint256 indexed gameId, uint64 kickoff);
    event UnsoldShareClaimed(uint256 indexed contestId, uint256 indexed tokenId, address indexed owner, uint256 amount);
    event GameScoresRequested(uint256 indexed gameId, bytes32 requestId); // someone requested game scores from the real world
    event GameScoresUpdated(uint256 indexed gameId, bytes32 requestId); // game scores were updated
    event GameScoreError(uint256 indexed gameId, bytes error); // there was an error fetching game scores

    ////////////////////////////////////
    ///////////    ERRORS    ////////////
    ////////////////////////////////////
    error ZeroAddress();
    error InsufficientPayment();
    error BoxAlreadyClaimed();
    error BoxNotInContest();
    error BoxDoesNotExist();
    error RandomValuesAlreadyFetched();
    error CooldownNotMet();
    error FailedToSendETH();
    error RewardsNotClaimable();
    error GameIdNotSet();
    error BoxCostNotSet();
    error BoxesCannotBeClaimed();
    error CallerNotContestCreator();
    error CallerNotRandomNumbers();
    error CallerNotContestsManager();
    error InvalidPayoutStrategy();
    error PayoutAlreadyMade();
    error PayoutCalculationFailed();
    error NoBoxesProvided();
    error NotBoxOwner();
    error BoxesCannotBeReleased();
    error InvalidPlayer();
    error UnsupportedToken();
    error NothingOwed();
    error FirstContestIdTooLow();
    error ContestCannotBeReopened();
    error RefundNotAvailable();
    error ReopenGraceActive();
    error UnknownGame();
    error TitleTooLong();
    error DescriptionTooLong();
    error InsufficientGas();
    error InvalidKickoff();

    // modifier for only random numbers contract
    modifier onlyRandomNumbers() {
        if (msg.sender != address(randomNumbers)) revert CallerNotRandomNumbers();
        _;
    }

    // modifier for only contests manager contract
    modifier onlyContestsManager() {
        if (msg.sender != address(contestsManager)) revert CallerNotContestsManager();
        _;
    }

    constructor(
        address treasury_,
        Boxes boxes_,
        GameScoreOracle gameScoreOracle_,
        ContestsManager contestsManager_,
        RandomNumbers randomNumbers_,
        uint256 firstContestId_
    )
    ConfirmedOwner(msg.sender) {
        if (treasury_ == address(0)) revert ZeroAddress();
        // start after every grid the shared Boxes collection already holds. The
        // argument is a floor; the collection's supply wins if it is higher, so
        // a legacy mint just before deployment cannot make the deploy revert.
        uint256 fromSupply = (boxes_.totalSupply() + NUM_BOXES_IN_CONTEST - 1) / NUM_BOXES_IN_CONTEST;
        if (firstContestId_ < fromSupply) firstContestId_ = fromSupply;
        firstContestId = firstContestId_;
        contestIdCounter = firstContestId_;
        nextTokenId = firstContestId_ * NUM_BOXES_IN_CONTEST;
        treasury = treasury_;
        boxes = boxes_;
        gameScoreOracle = gameScoreOracle_;
        contestsManager = contestsManager_;
        randomNumbers = randomNumbers_;
    }

    ////////////////////////////////////////////////
    ////////  CONTEST CREATOR FUNCTIONS  ///////////
    ////////////////////////////////////////////////
    /**
        Request randomness to assign numbers to rows and cols.
        Anyone can call this while all 100 boxes are held; the contest creator
        can call it at any time. Calling this stops claims and releases.
        Not available during REOPEN_GRACE after a reopen.
     */
    function fetchRandomValues(uint256 _contestId) external payable nonReentrant {
        // Get the current VRF request price from RandomNumbers contract
        uint256 requiredFee = randomNumbers.getCurrentRequestPrice();
        if (msg.value < requiredFee) revert InsufficientPayment();

        // fetch the contest
        IContestTypes.Contest storage contest = contests[_contestId];
        if (contest.randomValuesSet) revert RandomValuesAlreadyFetched();
        if (!contest.boxesCanBeClaimed) revert BoxesCannotBeClaimed();
        if (contest.creator == address(0)) revert CallerNotContestCreator();
        if (_inReopenGrace(_contestId)) revert ReopenGraceActive();
        uint256 sold = _claimedBoxCount(_contestId);
        if (msg.sender != contest.creator && sold < NUM_BOXES_IN_CONTEST) {
            revert CallerNotContestCreator();
        }

        _requestNumbers(_contestId, contest, sold, requiredFee);
        if (msg.value > requiredFee) _pay(msg.sender, msg.value - requiredFee, address(0));
    }

    /**
        Close claims and releases and ask RandomNumbers for the row and column
        digits, paying exactly `fee`. State is written before the external call.
     */
    function _requestNumbers(uint256 contestId, IContestTypes.Contest storage contest, uint256 sold, uint256 fee) internal {
        contest.boxesCanBeClaimed = false;
        randomValuesRequestedAt[contestId] = block.timestamp;
        soldBoxesAtLock[contestId] = sold;
        emit ScoresRequested(contestId);
        randomNumbers.requestRandomNumbers{value: fee}(contestId, msg.sender);
    }


    ////////////////////////////////////////////////
    ///////////    PUBLIC FUNCTIONS      ///////////
    ////////////////////////////////////////////////

    /**
        Create a new contest
     */
    function createContest(
        uint256 gameId,
        uint256 boxCost,
        address boxCurrency,
        string memory title,
        string memory description,
        address payoutStrategy
    ) external {
        if (gameId == 0) revert GameIdNotSet();
        if (boxCost == 0 || boxCost > MAX_BOX_COST) revert BoxCostNotSet();
        if (!approvedStrategies[payoutStrategy]) revert InvalidPayoutStrategy();
        if (bytes(title).length > MAX_TITLE_LENGTH) revert TitleTooLong();
        if (bytes(description).length > MAX_DESCRIPTION_LENGTH) revert DescriptionTooLong();
        gameHasContest[gameId] = true;

        // Legacy contests may mint during the multi-transaction upgrade.
        // Boxes has sequential minting and no burn path; skip their whole grids.
        uint256 supply = boxes.totalSupply();
        if (supply > nextTokenId) {
            contestIdCounter = (supply + NUM_BOXES_IN_CONTEST - 1) / NUM_BOXES_IN_CONTEST;
            nextTokenId = contestIdCounter * NUM_BOXES_IN_CONTEST;
        }

        // create the contest struct directly in storage
        IContestTypes.Contest storage contest = contests[contestIdCounter];
        contest.id = contestIdCounter; // the id of the contest
        contest.gameId = gameId; // the game that this contest is tied to
        contest.creator = msg.sender; // sender is the creator
        contest.rows = defaultScores; // default rows
        contest.cols = defaultScores; // default cols
        contest.boxCost = IContestTypes.Cost(boxCurrency, boxCost); // the cost of a box
        contest.boxesCanBeClaimed = true; // boxes can be claimed
        contest.title = title; // the title of the contest
        contest.description = description; // the description of the contest
        contest.payoutStrategy = payoutStrategy; // the payout strategy contract
        // add this to the list of contests created by the user
        contestsByUser[msg.sender].push(contestIdCounter);
        // mint 100 nfts for this contest
        for (uint256 i = 0; i < NUM_BOXES_IN_CONTEST;) {
            boxes.mint(nextTokenId);
            unchecked{ ++nextTokenId; }
            unchecked{ ++i; }
        }
        // emit event
        emit ContestCreated(contestIdCounter, msg.sender);
        // increment for the next contest that gets created
        unchecked{ ++contestIdCounter; }
    }

    /**
        Claim multiple boxes in the same contest. The caller pays and `player`
        receives the boxes. Boxes in the list that are already taken are skipped
        and not charged; the call reverts only if none can be claimed.
     */
    function claimBoxes(uint256[] memory tokenIds, address player) external payable nonReentrant {
        if (tokenIds.length == 0) revert NoBoxesProvided();
        if (player == address(0)) revert ZeroAddress();
        if (player == address(this)) revert InvalidPlayer();
        uint256 contestId = getTokenIdContestNumber(tokenIds[0]);
        // fetch the contest
        IContestTypes.Contest storage contest = contests[contestId];
        // check to make sure that the contest still allows for boxes to be claimed
        if (!contest.boxesCanBeClaimed) revert BoxesCannotBeClaimed();
        bool isEth = contest.boxCost.currency == address(0);

        // claim the boxes that are still available
        uint256 numClaimed = 0;
        for (uint256 i = 0; i < tokenIds.length;) {
            uint256 tokenId = tokenIds[i];
            if (getTokenIdContestNumber(tokenId) != contestId) revert BoxNotInContest();
            if (tokenId >= nextTokenId) revert BoxDoesNotExist();
            // skip boxes someone else already holds
            if (boxes.ownerOf(tokenId) == address(this)) {
                boxes.update(player, tokenId, address(this));
                emit BoxClaimed(contestId, tokenId);
                unchecked{ ++numClaimed; }
            }
            unchecked{ ++i; }
        }
        if (numClaimed == 0) revert BoxAlreadyClaimed();

        uint256 totalCost = contest.boxCost.amount * numClaimed;
        contest.boxesClaimed += numClaimed;
        contest.totalRewards += totalCost;

        // ETH beyond the box price; may pay for the numbers request below and
        // whatever is left goes back to the caller
        uint256 spare = msg.value;
        if (isEth) {
            if (totalCost > msg.value) revert InsufficientPayment();
            spare = msg.value - totalCost;
        } else {
            // the received amount must match exactly: fee-on-transfer and similar
            // tokens would leave the pooled balance short of what is owed
            IERC20 token = IERC20(contest.boxCost.currency);
            uint256 balanceBefore = token.balanceOf(address(this));
            token.safeTransferFrom(msg.sender, address(this), totalCost);
            if (token.balanceOf(address(this)) - balanceBefore != totalCost) revert UnsupportedToken();
        }

        // the counter can over-count (boxes sent back by plain transfer), so
        // confirm with real ownership. The claim that fills the grid requests
        // the numbers, paid from the caller's spare ETH or the randomness fund.
        // If that does not happen, anyone can request while the grid stays full.
        if (!gridFilled[contestId] && contest.boxesClaimed >= NUM_BOXES_IN_CONTEST
            && !_inReopenGrace(contestId)
            && _claimedBoxCount(contestId) == NUM_BOXES_IN_CONTEST) {
            gridFilled[contestId] = true;
            uint256 gasBefore = gasleft();
            try this.autoRequestNumbers(contestId, spare) returns (uint256 spent) {
                spare -= spent;
            } catch {
                // an inner call that ran out of gas leaves only the 1/64 reserve:
                // make the whole claim fail so the caller retries with enough gas
                if (gasleft() < gasBefore / 64 + 10_000) revert InsufficientGas();
                // a real VRF failure keeps the purchase; anyone can request
                // manually while the grid is full
            }
        }

        // change goes back to the caller; a caller that cannot take ETH is credited
        if (spare != 0) _pay(msg.sender, spare, address(0));
    }

    /** Isolate automatic VRF failure from the filling purchase. */
    function autoRequestNumbers(uint256 contestId, uint256 spare) external returns (uint256 spent) {
        require(msg.sender == address(this), "only self");
        uint256 fee = randomNumbers.getCurrentRequestPrice();
        if (spare >= fee) {
            spent = fee;
        } else if (randomnessFund >= fee) {
            randomnessFund -= fee;
        } else {
            return 0;
        }
        _requestNumbers(contestId, contests[contestId], NUM_BOXES_IN_CONTEST, fee);
    }

    /**
        Give up boxes and get back what was paid for them.
        Only the current owner of each box can release it, and only while the
        contest is still open for claims: once random values are requested or
        assigned, boxes can no longer be released.
        Released boxes go back to this contract and can be claimed again.
     */
    function releaseBoxes(uint256[] calldata tokenIds) external nonReentrant {
        uint256 numBoxesToRelease = tokenIds.length;
        if (numBoxesToRelease == 0) revert NoBoxesProvided();
        uint256 contestId = getTokenIdContestNumber(tokenIds[0]);
        IContestTypes.Contest storage contest = contests[contestId];
        if (!contest.boxesCanBeClaimed || contest.randomValuesSet) revert BoxesCannotBeReleased();

        uint256 boxCost = contest.boxCost.amount;
        for (uint256 i = 0; i < numBoxesToRelease;) {
            uint256 tokenId = tokenIds[i];
            if (getTokenIdContestNumber(tokenId) != contestId) revert BoxNotInContest();
            if (boxes.ownerOf(tokenId) != msg.sender) revert NotBoxOwner();
            // move the box back to this contract; passing the owner as auth makes
            // the Boxes contract re-check that msg.sender owns it
            boxes.update(address(this), tokenId, msg.sender);
            emit BoxReleased(contestId, tokenId, msg.sender, boxCost);
            unchecked{ ++i; }
        }

        uint256 refund = boxCost * numBoxesToRelease;
        contest.boxesClaimed -= numBoxesToRelease;
        contest.totalRewards -= refund;
        // the grid is no longer full
        gridFilled[contestId] = false;

        // a failed delivery (paused token, blocklisted holder) is credited to
        // `owed` so the release itself always succeeds
        _pay(msg.sender, refund, contest.boxCost.currency);
    }

    /**
        Withdraw payouts that could not be delivered when they were made,
        optionally to a different address.
     */
    function withdrawOwed(address currency, address to) external nonReentrant {
        if (to == address(0)) revert ZeroAddress();
        uint256 amount = owed[msg.sender][currency];
        if (amount == 0) revert NothingOwed();
        owed[msg.sender][currency] = 0;
        emit OwedWithdrawn(msg.sender, currency, to, amount);
        _sendOrRevert(to, amount, currency);
    }

    /**
        Push money owed to `account` to that account. Anyone can call this, so
        winners never have to claim themselves.
     */
    function withdrawOwedFor(address account, address currency) external nonReentrant {
        uint256 amount = owed[account][currency];
        if (amount == 0) revert NothingOwed();
        owed[account][currency] = 0;
        emit OwedWithdrawn(account, currency, account, amount);
        _sendOrRevert(account, amount, currency);
    }

    /**
        Reopen a contest whose numbers were requested but never assigned within
        RANDOMNESS_TIMEOUT. Claims and refunds work again and a late VRF answer
        for the old request is ignored. Anyone can call this.
     */
    function reopenContest(uint256 contestId) external {
        IContestTypes.Contest storage contest = contests[contestId];
        uint256 requestedAt = randomValuesRequestedAt[contestId];
        if (contest.randomValuesSet || contest.boxesCanBeClaimed || requestedAt == 0
            || block.timestamp < requestedAt + RANDOMNESS_TIMEOUT) revert ContestCannotBeReopened();
        contest.boxesCanBeClaimed = true;
        randomValuesRequestedAt[contestId] = 0;
        reopenedAt[contestId] = block.timestamp;
        gridFilled[contestId] = false;
        emit ContestReopened(contestId);
    }

    /**
        Refund a contest whose game never produced a payout. Available after
        30 days from scheduled kickoff without a score report, only if no
        payout of any kind has been made. The first call switches the contest to
        refund mode, which blocks payouts for good, so the payout split can never
        change after money has moved. Anyone can call this; each listed box's
        current holder receives the box price and the box returns to this
        contract. Boxes this contract holds are skipped.
     */
    function refundUnreportedContest(uint256[] calldata tokenIds) external nonReentrant {
        if (tokenIds.length == 0) revert NoBoxesProvided();
        uint256 contestId = getTokenIdContestNumber(tokenIds[0]);
        IContestTypes.Contest storage contest = contests[contestId];
        if (!refundMode[contestId]) {
            if (cancelled[contestId] || !_refundAvailable(contest)) revert RefundNotAvailable();
            refundMode[contestId] = true;
            emit RefundModeStarted(contestId);
        }

        uint256 boxCost = contest.boxCost.amount;
        address currency = contest.boxCost.currency;
        for (uint256 i = 0; i < tokenIds.length;) {
            uint256 tokenId = tokenIds[i];
            if (getTokenIdContestNumber(tokenId) != contestId) revert BoxNotInContest();
            address holder = boxes.ownerOf(tokenId);
            if (holder != address(this)) {
                boxes.update(address(this), tokenId, holder);
                contest.boxesClaimed -= 1;
                contest.totalRewards -= boxCost;
                emit BoxReleased(contestId, tokenId, holder, boxCost);
                _pay(holder, boxCost, currency);
            }
            unchecked{ ++i; }
        }
    }

    /// Load or reschedule games before their scheduled kickoff. All grids share the same deadline.
    function setGameKickoffs(uint256[] calldata ids, uint64[] calldata times) external onlyOwner {
        if (ids.length == 0 || ids.length != times.length) revert InvalidKickoff();
        for (uint256 i; i < ids.length; ++i) {
            uint64 previous = gameKickoff[ids[i]];
            if (ids[i] == 0 || times[i] <= block.timestamp
                || (previous != 0 && previous <= block.timestamp)) revert InvalidKickoff();
            gameKickoff[ids[i]] = times[i];
            emit GameKickoffSet(ids[i], times[i]);
        }
    }

    function _refundAvailable(IContestTypes.Contest storage contest) internal view returns (bool) {
        uint256 kickoff = gameKickoff[contest.gameId];
        if (!contest.randomValuesSet || contest.payoutsPaid.totalPayoutsMade != 0
            || kickoff == 0 || block.timestamp < kickoff + RESULT_TIMEOUT) return false;
        // A pregame poll writes no scores: quarter 0 (CRE) or 255 (Functions encodes
        // period 0 - 1). A real 0-0 final still sets completed.
        (, uint8 quarter,, bool completed, uint256 scores, uint256 digits, uint8 changes)
            = gameScoreOracle.gameScores(contest.gameId);
        return (quarter == 0 || quarter == type(uint8).max)
            && !completed && scores == 0 && digits == 0 && changes == 0;
    }

    /// A completed game blocks cancellation only if its strategy accepts the final.
    /// A final it can never pay (e.g. 0-0 for score changes) would otherwise lock the pot.
    /// A score-change final whose list is not stored yet is payable later, not never:
    /// only a final that recorded zero score changes (a real 0-0) counts as unpayable.
    function _finalIsPayable(IContestTypes.Contest storage grid) internal view returns (bool ok) {
        if (!gameScoreOracle.isGameCompleted(grid.gameId)) return false;
        IPayoutStrategy strategy = IPayoutStrategy(grid.payoutStrategy);
        (ok,) = strategy.validateGameState(grid.gameId, gameScoreOracle);
        if (!ok && strategy.requiresScoreChanges()) {
            ok = gameScoreOracle.getTotalScoreChanges(grid.gameId) != 0;
        }
    }

    /// The oracle has no cancellation flag. The owner attests to an abandoned game
    /// only after 30 days. Anyone can then push shares via distributeUnsoldShare.
    function cancelContest(uint256 contestId) external onlyOwner nonReentrant {
        IContestTypes.Contest storage grid = contests[contestId];
        uint256 kickoff = gameKickoff[grid.gameId];
        if (kickoff == 0 || block.timestamp < kickoff + RESULT_TIMEOUT
            || !grid.randomValuesSet || soldBoxesAtLock[contestId] == 0
            || cancelled[contestId] || refundMode[contestId] || treasuryFeePaid[contestId]
            || quarterPaid[contestId][4] || _finalIsPayable(grid)) {
            revert RefundNotAvailable();
        }
        cancelled[contestId] = true;
        // Paid includes owed credits and earlier unsold awards. Preserve the
        // cumulative per-token claims; return the uncharged treasury fee too.
        uint256 remaining = grid.totalRewards - grid.payoutsPaid.totalAmountPaid;
        unsoldWinnings[contestId] += remaining;
        emit ContestCancelled(contestId, remaining);
    }

    /**
        Pay out unsold winnings and any cancelled contest balance. Each box that
        was sold when numbers were requested gets an equal share, paid to the
        box's current owner. Anyone can call this for any boxes of one contest,
        so a whole contest can be settled in one call; boxes with nothing due
        are skipped, and a failed transfer is credited to `owed`.
     */
    function distributeUnsoldShare(uint256[] calldata tokenIds) external nonReentrant {
        if (tokenIds.length == 0) revert NoBoxesProvided();
        uint256 contestId = getTokenIdContestNumber(tokenIds[0]);
        uint256 sold = soldBoxesAtLock[contestId];
        if (sold == 0) revert NothingOwed();
        uint256 perBox = unsoldWinnings[contestId] / sold;
        address currency = contests[contestId].boxCost.currency;
        bool paidAny;
        for (uint256 i = 0; i < tokenIds.length;) {
            uint256 tokenId = tokenIds[i];
            if (getTokenIdContestNumber(tokenId) != contestId) revert BoxNotInContest();
            address holder = boxes.ownerOf(tokenId);
            uint256 amount = perBox - unsoldShareClaimed[tokenId];
            if (holder != address(this) && amount != 0) {
                unsoldShareClaimed[tokenId] = perBox;
                paidAny = true;
                emit UnsoldShareClaimed(contestId, tokenId, holder, amount);
                _pay(holder, amount, currency);
            }
            unchecked{ ++i; }
        }
        if (!paidAny) revert NothingOwed();
    }

    /**
        Send the rounding remainder of the unsold-box share to the treasury once
        cancelled or after final settlement, so the pool can no
        longer grow. Anyone can call.
     */
    function sweepUnsoldRemainder(uint256 contestId) external nonReentrant {
        uint256 sold = soldBoxesAtLock[contestId];
        IContestTypes.Contest storage grid = contests[contestId];
        uint256 net = grid.totalRewards - grid.totalRewards * TREASURY_FEE / PERCENT_DENOMINATOR;
        if ((!cancelled[contestId] && (grid.payoutsPaid.totalAmountPaid != net
            || !treasuryFeePaid[contestId] || !quarterPaid[contestId][4]))
            || unsoldRemainderSwept[contestId] || sold == 0) revert NothingOwed();
        uint256 pool = unsoldWinnings[contestId];
        uint256 remainder = pool - (pool / sold) * sold;
        if (remainder == 0) revert NothingOwed();
        unsoldRemainderSwept[contestId] = true;
        _pay(treasury, remainder, contests[contestId].boxCost.currency);
    }

    /**
        Add ETH to the fund that pays for automatic numbers requests.
     */
    function fundRandomness() external payable {
        randomnessFund += msg.value;
        emit RandomnessFunded(msg.sender, msg.value);
    }

    /**
     * @dev Process all available payouts for a contest using its payout strategy
     */
    function processPayouts(uint256 contestId) external nonReentrant {
        IContestTypes.Contest storage contest = contests[contestId];
        if (!contest.randomValuesSet || refundMode[contestId] || cancelled[contestId]) revert RewardsNotClaimable();

        // Validate game state with the payout strategy
        IPayoutStrategy strategy = IPayoutStrategy(contest.payoutStrategy);
        (bool isValid,) = strategy.validateGameState(contest.gameId, gameScoreOracle);
        if (!isValid) revert RewardsNotClaimable();

        // Calculate total pot after treasury fee
        uint256 totalPotAfterFee = contest.totalRewards - (contest.totalRewards * TREASURY_FEE / PERCENT_DENOMINATOR);

        IPayoutStrategy.PayoutInfo[] memory payouts;
        try strategy.calculatePayouts(
            contestId,
            contest.gameId,
            totalPotAfterFee,
            gameScoreOracle,
            this.getBoxOwner
        ) returns (IPayoutStrategy.PayoutInfo[] memory result) {
            payouts = result;
        } catch {
            revert PayoutCalculationFailed();
        }

        address currency = contest.boxCost.currency;
        for (uint256 i = 0; i < payouts.length; i++) {
            IPayoutStrategy.PayoutInfo memory payout = payouts[i];

            // Generate unique payout ID
            bytes32 payoutId = keccak256(abi.encodePacked(
                contestId,
                payout.quarter,
                payout.eventIndex,
                payout.reason
            ));

            // Skip payouts that have already been made
            if (contest.payoutsPaid.payoutsMade[payoutId]) continue;

            // no strategy can pay out more than this contest's own pot: clamp to
            // what is left so a faulty strategy or drifting oracle data cannot
            // reach other contests' funds or lock the remaining payouts
            uint256 remaining = totalPotAfterFee - contest.payoutsPaid.totalAmountPaid;
            uint256 amount = payout.amount > remaining ? remaining : payout.amount;

            contest.payoutsPaid.payoutsMade[payoutId] = true;
            contest.payoutsPaid.totalPayoutsMade++;
            contest.payoutsPaid.totalAmountPaid += amount;
            if (payout.quarter != 0) quarterPaid[contestId][payout.quarter] = true;

            if (payout.winner == address(this)) {
                // nobody holds this box: share it among the boxes that were sold
                if (soldBoxesAtLock[contestId] == 0) {
                    _pay(treasury, amount, currency);
                } else {
                    unsoldWinnings[contestId] += amount;
                }
            } else {
                _pay(payout.winner, amount, currency);
            }
        }

        // Send treasury fee if final payout is complete
        _sendTreasuryFeeIfComplete(contest);
    }

    /**
     * @dev Get the owner of a box given the contest ID and row/col scores
     * This function is used as a callback by payout strategies
     */
    function getBoxOwner(uint256 contestId, uint256 rowScore, uint256 colScore) external view returns (address) {
        IContestTypes.Contest storage contest = contests[contestId];

        // Find the box position that matches these scores
        for (uint8 row = 0; row < 10; row++) {
            if (contest.rows[row] == rowScore) {
                for (uint8 col = 0; col < 10; col++) {
                    if (contest.cols[col] == colScore) {
                        uint256 tokenId = contestId * 100 + row * 10 + col;
                        return boxes.ownerOf(tokenId);
                    }
                }
            }
        }

        // Should never reach here if contest is properly set up
        return address(this); // Return contract address if no owner found
    }

    /**
     * @dev Send treasury fee if all payouts are complete
     */
    function _sendTreasuryFeeIfComplete(IContestTypes.Contest storage contest) internal {
        if (treasuryFeePaid[contest.id]) return;
        bool gameCompleted = gameScoreOracle.isGameCompleted(contest.gameId);

        if (gameCompleted) {
            treasuryFeePaid[contest.id] = true;
            _pay(treasury, contest.totalRewards * TREASURY_FEE / PERCENT_DENOMINATOR, contest.boxCost.currency);
        }
    }

    /**
        Request fresh quarter scores. The oracle request parameters come from
        owner configuration; the caller's values are ignored. The signature is
        kept so existing callers keep working.
     */
    function fetchFreshGameScores(
        uint64,
        uint32,
        bytes32,
        uint256 gameId
    ) external {
        if (!gameHasContest[gameId]) revert UnknownGame();
        gameScoreOracle.fetchGameScores(
            oracleSubscriptionId,
            oracleGasLimit,
            oracleJobId,
            gameId
        );
    }

    /**
        Request score changes. See fetchFreshGameScores for the parameters.
     */
    function fetchFreshScoreChanges(
        uint64,
        uint32,
        bytes32,
        uint256 gameId
    ) external {
        if (!gameHasContest[gameId]) revert UnknownGame();
        gameScoreOracle.fetchScoreChanges(
            oracleSubscriptionId,
            oracleGasLimit,
            oracleJobId,
            gameId
        );
    }

    ////////////////////////////////////////////////
    ///////////   INTERNAL FUNCTIONS     ///////////
    ////////////////////////////////////////////////
    function _inReopenGrace(uint256 contestId) internal view returns (bool) {
        uint256 at = reopenedAt[contestId];
        return at != 0 && block.timestamp < at + REOPEN_GRACE;
    }

    /**
        Count the boxes of a contest held by someone other than this contract.
        Ownership is the source of truth: boxes can be sent back to this
        contract with a plain ERC721 transfer without touching boxesClaimed.
     */
    function _claimedBoxCount(uint256 contestId) internal view returns (uint256 count) {
        uint256 firstToken = contestId * NUM_BOXES_IN_CONTEST;
        for (uint256 i = 0; i < NUM_BOXES_IN_CONTEST;) {
            if (boxes.ownerOf(firstToken + i) != address(this)) {
                unchecked{ ++count; }
            }
            unchecked{ ++i; }
        }
    }

    /**
        Send a payout without letting a failed transfer block anyone else:
        if the transfer fails, the amount is credited to `to` in `owed`.
     */
    function _pay(address to, uint256 amount, address currency) internal {
        if (amount == 0) return;
        bool sent;
        if (currency == address(0)) {
            assembly ("memory-safe") {
                sent := call(50000, to, amount, 0, 0, 0, 0)
            }
        } else {
            bytes memory data = abi.encodeCall(IERC20.transfer, (to, amount));
            assembly ("memory-safe") {
                let ok := call(100000, currency, 0, add(data, 32), mload(data), 0, 32)
                switch returndatasize()
                case 0 { sent := and(ok, gt(extcodesize(currency), 0)) }
                default { sent := and(ok, and(gt(returndatasize(), 31), eq(mload(0), 1))) }
            }
        }
        if (!sent) {
            owed[to][currency] += amount;
            emit PayoutOwed(to, currency, amount);
        }
    }

    /**
        Send ETH or tokens for a caller-initiated withdrawal; reverts on failure.
     */
    function _sendOrRevert(address to, uint256 amount, address currency) internal {
        if (currency == address(0)) {
            _sendEth(to, amount);
        } else {
            IERC20(currency).safeTransfer(to, amount);
        }
    }

    /**
        Given an address and amount, send the amount in ETH to the address
     */
    function _sendEth (address to, uint256 amount) internal {
        (bool sent,) = payable(to).call{ value: amount }("");
        if (!sent) revert FailedToSendETH();
    }

    ////////////////////////////////////////////////
    ///////////     OWNER FUNCTIONS      ///////////
    ////////////////////////////////////////////////

    /**
        Sets The Address Of The Treasury
        @param treasury_ treasury address - cannot be 0
     */
    function setTreasury(address treasury_) external onlyOwner {
        if (treasury_ == address(0)) revert ZeroAddress();
        treasury = treasury_;
    }

    /**
        Sets The Address Of The Random Numbers Contract
        @param randomNumbers_ random numbers contract address - cannot be 0
     */
    function setRandomNumbers(address randomNumbers_) external onlyOwner {
        if (randomNumbers_ == address(0)) revert ZeroAddress();
        randomNumbers = RandomNumbers(randomNumbers_);
    }

    /**
        Sets The Address Of The Game Score Oracle Contract
        @param gameScoreOracle_ game score oracle contract address - cannot be 0
     */
    function setGameScoreOracle(address gameScoreOracle_) external onlyOwner {
        if (gameScoreOracle_ == address(0)) revert ZeroAddress();
        gameScoreOracle = GameScoreOracle(gameScoreOracle_);
    }

    /**
        Allow or disallow a payout strategy for new contests. Contests that
        already use a strategy keep it.
     */
    function setApprovedStrategy(address strategy, bool approved) external onlyOwner {
        if (strategy == address(0)) revert ZeroAddress();
        if (approved) {
            // sanity check that it speaks the strategy interface
            IPayoutStrategy(strategy).getStrategyType();
        }
        approvedStrategies[strategy] = approved;
        emit StrategyApprovalSet(strategy, approved);
    }

    /**
        Withdraw from the randomness fund. Only the fund is reachable, not pots.
     */
    function withdrawRandomnessFund(uint256 amount, address to) external onlyOwner {
        if (to == address(0)) revert ZeroAddress();
        randomnessFund -= amount;
        _sendEth(to, amount);
    }

    /**
        Set the oracle request parameters used by the score passthroughs.
     */
    function setOracleRequestConfig(uint64 subscriptionId, uint32 gasLimit, bytes32 jobId) external onlyOwner {
        oracleSubscriptionId = subscriptionId;
        oracleGasLimit = gasLimit;
        oracleJobId = jobId;
    }

    ////////////////////////////////////////////////
    ///////////      READ FUNCTIONS      ///////////
    ////////////////////////////////////////////////
    /**
        Given a contest and tokenId, return the assigned scores for the box's row and col position.
        Returns (0, 0) for contests this deployment does not hold, so metadata
        for boxes minted by an earlier deployment does not revert.
     */
    function fetchBoxScores(
        uint256 contestId, uint256 tokenId
    ) public view returns(uint256 rowScore, uint256 colScore) {
        IContestTypes.Contest storage contest = contests[contestId];
        if (contest.rows.length != 10 || contest.cols.length != 10) return (0, 0);
        uint256 boxId = tokenId % 100; // makes this a number between 0-99
        // get the row and col positions of the box
        uint256 colPosition = boxId % 10; // box 45 becomes 5, 245 becomes 5, etc.
        uint256 rowPosition = boxId / 10; // box 92 is in row 9
        // get the scores of the box
        rowScore = contest.rows[rowPosition];
        colScore = contest.cols[colPosition];
        return (rowScore, colScore);
    }

    /**
     * @dev Check if a specific payout has been made
     */
    function isPayoutMade(uint256 contestId, bytes32 payoutId) public view returns (bool) {
        return contests[contestId].payoutsPaid.payoutsMade[payoutId];
    }

    /**
     * @dev Get payout statistics for a contest
     */
    function getPayoutStats(uint256 contestId) external view returns (
        uint256 totalPayoutsMade,
        uint256 totalAmountPaid
    ) {
        IContestTypes.Contest storage contest = contests[contestId];
        return (contest.payoutsPaid.totalPayoutsMade, contest.payoutsPaid.totalAmountPaid);
    }

    /**
     * @dev Get contest data without mapping fields (for ContestsManager compatibility)
     * Since Contest struct contains mappings, we return a ContestView without those fields
     */
    function getContestData(uint256 contestId) external view returns (IContestTypes.ContestView memory) {
        IContestTypes.Contest storage contest = contests[contestId];

        // Create a new contest view without the mapping fields
        IContestTypes.ContestView memory contestData = IContestTypes.ContestView({
            id: contest.id,
            gameId: contest.gameId,
            creator: contest.creator,
            rows: contest.rows,
            cols: contest.cols,
            boxCost: contest.boxCost,
            boxesCanBeClaimed: contest.boxesCanBeClaimed,
            payoutsPaid: IContestTypes.PayoutTrackerView({
                totalPayoutsMade: contest.payoutsPaid.totalPayoutsMade,
                totalAmountPaid: contest.payoutsPaid.totalAmountPaid
            }),
            totalRewards: contest.totalRewards,
            boxesClaimed: contest.boxesClaimed,
            randomValues: contest.randomValues,
            randomValuesSet: contest.randomValuesSet,
            title: contest.title,
            description: contest.description,
            payoutStrategy: contest.payoutStrategy
        });

        return contestData;
    }

    function getTokenIdContestNumber(uint256 tokenId) public pure returns (uint256) {
        return tokenId / 100;
    }

    /**
     * @dev Get whether random values are set for a contest (for Boxes contract)
     */
    function isRandomValuesSet(uint256 contestId) external view returns (bool) {
        return contests[contestId].randomValuesSet;
    }

    /**
     * @dev Read by Boxes metadata, which shows "Has Unclaimed Rewards" when this
     * returns false. Returns true once the payout for `quarter` has been made,
     * so the deployed Boxes contract shows the correct value.
     */
    function hasUnclaimedRewards(uint256 contestId, uint8 quarter) external view returns (bool) {
        return quarterPaid[contestId][quarter];
    }

    // Essential getter functions (optimized)
    function fetchContestCols(uint256 contestId) external view returns (uint8[] memory) {
        return contests[contestId].cols;
    }

    function fetchContestRows(uint256 contestId) external view returns (uint8[] memory) {
        return contests[contestId].rows;
    }

    /**
     * Quarters a box won, using the same convention as payouts: the row is the
     * home digit and the column is the away digit. ContestsManager compares the
     * first argument with the away digit, so the arguments are passed swapped.
     */
    function getWinningQuarters(uint256 contestId, uint256 rowScore, uint256 colScore, IContestTypes.GameScore memory gameScores) public view returns (uint8[] memory) {
        if (!contests[contestId].randomValuesSet) return new uint8[](0);
        return contestsManager.calculateWinningQuarters(colScore, rowScore, gameScores);
    }

    function getGameScores(uint256 gameId) public view returns (IContestTypes.GameScore memory) {
        (uint8 homeQ1LastDigit, uint8 homeQ2LastDigit, uint8 homeQ3LastDigit, uint8 homeFLastDigit, uint8 awayQ1LastDigit, uint8 awayQ2LastDigit, uint8 awayQ3LastDigit, uint8 awayFLastDigit, uint8 qComplete, bool requestInProgress) = gameScoreOracle.getGameScores(gameId);
        bool gameCompleted = gameScoreOracle.isGameCompleted(gameId);
        return IContestTypes.GameScore(gameId, homeQ1LastDigit, homeQ2LastDigit, homeQ3LastDigit, homeFLastDigit, awayQ1LastDigit, awayQ2LastDigit, awayQ3LastDigit, awayFLastDigit, qComplete, requestInProgress, gameCompleted);
    }

    /**
     * @dev Accepts Boxes NFTs (the Boxes contract mints with _safeMint to this contract).
     */
    function onERC721Received(address, address from, uint256, bytes calldata)
        external view override returns (bytes4)
    {
        if (msg.sender != address(boxes) || from != address(0)) revert UnsupportedToken();
        return this.onERC721Received.selector;
    }

    /**
     * Callback from RandomNumbers. Ignores contests that do not exist, are not
     * waiting for numbers, already have numbers, or receive malformed arrays,
     * so a retried or stray request can never change assigned numbers.
     */
    function fulfillRandomNumbers(
        uint256 contestId,
        uint8[] memory rows,
        uint8[] memory cols
    ) external onlyRandomNumbers {
        IContestTypes.Contest storage contest = contests[contestId];
        if (contest.creator == address(0) || contest.boxesCanBeClaimed || contest.randomValuesSet) return;
        if (rows.length != 10 || cols.length != 10) return;
        contest.randomValuesSet = true;
        contest.rows = rows;
        contest.cols = cols;
        randomValuesAssignedAt[contestId] = block.timestamp;

        emit ScoresAssigned(contestId);
    }

    /**
        Update contest title and/or description - only callable by ContestsManager
     */
    function updateContestInfoInternal(uint256 _contestId, string memory _newTitle, string memory _newDescription) external onlyContestsManager {
        IContestTypes.Contest storage contest = contests[_contestId];
        contest.title = _newTitle;
        contest.description = _newDescription;
    }
}
