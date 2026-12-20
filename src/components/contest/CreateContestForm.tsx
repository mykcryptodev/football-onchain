"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { memo, useCallback, useEffect, useState } from "react";
import { type Control, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import {
  getContract,
  prepareContractCall,
  toUnits,
  ZERO_ADDRESS,
} from "thirdweb";
import { TokenIcon, TokenProvider, TransactionButton } from "thirdweb/react";
import { formatUnits } from "viem";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  chain,
  contests,
  quartersOnlyPayoutStrategy,
  scoreChangesPayoutStrategy,
  usdc,
} from "@/constants";
import { abi } from "@/constants/abis/contests";
import { useNFLGames } from "@/hooks/useNFLGames";
import { type Token, useTokens } from "@/hooks/useTokens";
import { queryKeys } from "@/lib/query-keys";
import { resolveTokenIcon } from "@/lib/utils";
import { client } from "@/providers/Thirdweb";

import { TokenPicker } from "./TokenPicker";
import { PayoutStrategyType } from "./types";

// Types for API responses
type CurrentWeekResponse = {
  week: number;
  season: number;
  seasonYear: number;
};

// Form validation schema
const maxWeeksBySeason = { "1": 4, "2": 18, "3": 5 };
const createContestSchema = (decimals: number) =>
  z.object({
    title: z
      .string()
      .trim()
      .min(3, {
        message: "Contest title must be at least 3 characters.",
      })
      .max(100, {
        message: "Contest title must not exceed 100 characters.",
      })
      .refine(
        value => new TextEncoder().encode(value).length <= 100,
        "Shorten the title. Some characters use more than one byte.",
      ),
    description: z
      .string()
      .trim()
      .min(10, {
        message: "Description must be at least 10 characters.",
      })
      .max(500, {
        message: "Description must not exceed 500 characters.",
      }),
    seasonType: z.enum(["1", "2", "3"], {
      message: "Please select a season type.",
    }),
    week: z.string().min(1, {
      message: "Please select a week.",
    }),
    gameId: z.string().min(1, {
      message: "Please select a game.",
    }),
    boxCost: z
      .string()
      .refine(
        value =>
          /^(?:\d+\.?\d*|\.\d+)$/.test(value) &&
          Number.isFinite(Number(value)) &&
          Number(value) > 0,
        "Enter a positive cost per square.",
      )
      .refine(
        value => (value.split(".")[1]?.length ?? 0) <= decimals,
        "Use at most " + decimals + " decimal places for this token.",
      ),
    currency: z.string().min(1, {
      message: "Please select a currency.",
    }),
    maxParticipants: z.string().refine(
      val => {
        const num = parseInt(val);
        return !isNaN(num) && num >= 10 && num <= 100;
      },
      {
        message: "Max participants must be between 10 and 100.",
      },
    ),
    payoutStrategy: z.enum(
      Object.values(PayoutStrategyType) as [string, ...string[]],
      {
        message: "Please select a payout strategy.",
      },
    ),
  });

type CreateContestFormValues = z.infer<ReturnType<typeof createContestSchema>>;

const CurrencyIcon = memo(function CurrencyIcon({
  selectedToken,
}: {
  selectedToken: Token;
}) {
  return (
    <TokenProvider
      address={selectedToken.address}
      chain={chain}
      client={client}
    >
      <TokenIcon
        className="size-6 flex-shrink-0"
        iconResolver={async () => await resolveTokenIcon(selectedToken)}
      />
    </TokenProvider>
  );
});

function GridTotal({
  control,
  token,
}: {
  control: Control<CreateContestFormValues>;
  token: Token | null;
}) {
  const cost = useWatch({ control, name: "boxCost" });
  const valid =
    token &&
    createContestSchema(token.decimals).shape.boxCost.safeParse(cost).success;
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl bg-muted px-3 py-3 text-sm">
      <span className="shrink-0 text-muted-foreground">
        100 boxes · before fees
      </span>
      <strong
        key={cost}
        className="selection-total text-right tabular-nums [overflow-wrap:anywhere]"
      >
        {valid
          ? formatUnits(toUnits(cost, token.decimals) * 100n, token.decimals) +
            " " +
            token.symbol
          : "—"}
      </strong>
    </div>
  );
}

function CostEstimate({
  control,
  token,
}: {
  control: Control<CreateContestFormValues>;
  token: Token | null;
}) {
  const cost = useWatch({ control, name: "boxCost" });
  const usd = Number(cost) * (token?.priceUsd ?? 0);
  return (
    <FormDescription className="text-xs tabular-nums">
      {usd > 0 && Number.isFinite(usd)
        ? usd < 0.01
          ? "Under $0.01 USD"
          : "≈ $" + usd.toFixed(2) + " USD"
        : "Per square"}
    </FormDescription>
  );
}

export function CreateContestForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [tokenPickerOpen, setTokenPickerOpen] = useState(false);
  const [selectedToken, setSelectedToken] = useState<Token | null>(null);
  const { tokens, fetchTokens } = useTokens();

  const form = useForm<CreateContestFormValues>({
    resolver: zodResolver(createContestSchema(selectedToken?.decimals ?? 18)),
    mode: "onChange",
    defaultValues: {
      title: "",
      description: "",
      seasonType: "2",
      week: "",
      gameId: "",
      boxCost: "",
      currency: "",
      maxParticipants: "100",
      payoutStrategy: PayoutStrategyType.QUARTERS_ONLY,
    },
  });

  useEffect(() => {
    if (selectedToken && form.getValues("boxCost"))
      void form.trigger("boxCost");
  }, [selectedToken, form]);

  function resetContest() {
    form.reset({
      ...form.formState.defaultValues,
      seasonType: form.getValues("seasonType"),
      week: form.getValues("week"),
    });
    if (selectedToken) form.setValue("currency", selectedToken.address);
  }

  // Watch for changes in season type or week
  const seasonType = form.watch("seasonType");
  const week = form.watch("week");

  // Use the new useNFLGames hook
  const {
    games,
    isLoading: loadingGames,
    error: gamesError,
  } = useNFLGames(seasonType, week);

  // Store contract instance in state so we can use it for event parsing
  const [contestContract] = useState(() =>
    getContract({
      client,
      chain,
      address: contests[chain.id],
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      abi: abi as any,
    }),
  );

  const createContestCreationTx = useCallback(async () => {
    if (!(await form.trigger(undefined, { shouldFocus: true })))
      throw new Error("Check the highlighted contest details.");
    const formData = createContestSchema(selectedToken?.decimals ?? 18).parse(
      form.getValues(),
    );

    // Use the selected token
    if (!selectedToken) {
      throw new Error("Please select a valid currency");
    }

    // Convert box cost to wei using the token's decimals
    const decimals = selectedToken.decimals;
    const boxCostWei = toUnits(formData.boxCost, decimals);

    // Get currency address (use zero address for native ETH)
    const currencyAddress =
      selectedToken.symbol === "ETH" ? ZERO_ADDRESS : selectedToken.address;

    // Get payout strategy address based on selection
    const payoutStrategyAddress =
      formData.payoutStrategy === PayoutStrategyType.QUARTERS_ONLY
        ? quartersOnlyPayoutStrategy[chain.id]
        : scoreChangesPayoutStrategy[chain.id];

    // Prepare the contract call
    return prepareContractCall({
      contract: contestContract,
      method: "createContest",
      params: [
        BigInt(formData.gameId), // gameId
        boxCostWei, // boxCost
        currencyAddress, // boxCurrency
        formData.title, // title
        formData.description, // description
        payoutStrategyAddress, // payoutStrategy
      ],
    });
  }, [form, selectedToken, contestContract]);

  // Fetch current week/season on component mount
  useEffect(() => {
    let active = true;
    const fetchCurrentWeek = async () => {
      try {
        const response = await fetch("/api/games/current");
        if (response.ok) {
          const data: CurrentWeekResponse = await response.json();
          const season = String(data.season);
          if (
            !active ||
            form.getValues("week") ||
            form.getFieldState("seasonType").isDirty ||
            (season !== "1" && season !== "2" && season !== "3") ||
            !Number.isInteger(data.week) ||
            data.week < 1 ||
            data.week > maxWeeksBySeason[season]
          )
            return;
          form.setValue("seasonType", season);
          form.setValue("week", String(data.week), { shouldValidate: true });
        }
      } catch (error) {
        console.error("Error fetching current week:", error);
      }
    };

    fetchCurrentWeek();
    fetchTokens().catch(error => {
      console.error("Error fetching tokens:", error);
      toast.error("Error fetching tokens");
    });
    return () => {
      active = false;
    };
  }, [form, fetchTokens]);

  // Set default currency to USDC when tokens are loaded
  useEffect(() => {
    if (tokens.length > 0 && !selectedToken) {
      const usdcToken = tokens.find(
        token => token.address.toLowerCase() === usdc[chain.id].toLowerCase(),
      );
      if (usdcToken) {
        setSelectedToken(usdcToken);
        form.setValue("currency", usdcToken.address, { shouldValidate: true });
      }
    }
  }, [tokens, selectedToken, form]);

  return (
    <Card>
      <CardHeader className="px-4 sm:px-6">
        <CardTitle>Contest Details</CardTitle>
        <CardDescription>All fields are required.</CardDescription>
      </CardHeader>
      <CardContent className="px-4 sm:px-6">
        <Form {...form}>
          <form
            className="space-y-6"
            onSubmit={event => {
              event.preventDefault();
              void form.trigger(undefined, { shouldFocus: true });
            }}
          >
            {/* Contest Title */}
            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Contest Title</FormLabel>
                  <FormControl>
                    <Input
                      className="h-11"
                      maxLength={100}
                      placeholder="Sunday night squares"
                      {...field}
                    />
                  </FormControl>
                  <FormDescription className="text-xs">
                    3–100 characters.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Description */}
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    <Textarea
                      className="min-h-24"
                      maxLength={500}
                      placeholder="Share the rules for your pool…"
                      {...field}
                    />
                  </FormControl>
                  <FormDescription className="text-xs">
                    10–500 characters.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Season Type, Week, and Game Selection */}
            <div className="grid grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] gap-3">
              {/* Season Type */}
              <FormField
                control={form.control}
                name="seasonType"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Season Type</FormLabel>
                    <Select
                      value={field.value}
                      onValueChange={value => {
                        if (!value || value === field.value) return;
                        field.onChange(value);
                        form.setValue("week", "");
                        form.setValue("gameId", "");
                      }}
                    >
                      <FormControl>
                        <SelectTrigger className="w-full min-w-0 min-h-11 text-left whitespace-normal">
                          <SelectValue placeholder="Select season type" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="1">Preseason</SelectItem>
                        <SelectItem value="2">Regular Season</SelectItem>
                        <SelectItem value="3">Postseason</SelectItem>
                      </SelectContent>
                    </Select>

                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Week */}
              <FormField
                control={form.control}
                name="week"
                render={({ field }) => {
                  const maxWeeks = maxWeeksBySeason[seasonType];
                  const weekOptions = Array.from(
                    { length: maxWeeks },
                    (_, i) => i + 1,
                  );

                  return (
                    <FormItem>
                      <FormLabel>Week</FormLabel>
                      <Select
                        value={field.value}
                        onValueChange={value => {
                          if (!value || value === field.value) return;
                          field.onChange(value);
                          form.setValue("gameId", "");
                        }}
                      >
                        <FormControl>
                          <SelectTrigger className="w-full min-w-0 min-h-11 text-left whitespace-normal">
                            <SelectValue placeholder="Select week" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {weekOptions.map(week => (
                            <SelectItem key={week} value={week.toString()}>
                              Week {week}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      <FormMessage />
                    </FormItem>
                  );
                }}
              />

              {/* Game Selection */}
              <FormField
                control={form.control}
                name="gameId"
                render={({ field }) => (
                  <FormItem className="col-span-full">
                    <FormLabel>Game</FormLabel>
                    <Select
                      disabled={loadingGames || games.length === 0}
                      value={field.value}
                      onValueChange={field.onChange}
                    >
                      <FormControl>
                        <SelectTrigger className="w-full min-w-0 min-h-11 text-left whitespace-normal">
                          <SelectValue
                            placeholder={
                              !week
                                ? "Choose a week first"
                                : gamesError
                                  ? "Unable to load games"
                                  : loadingGames
                                    ? "Loading games..."
                                    : games.length === 0
                                      ? "No games available"
                                      : "Select a game"
                            }
                          >
                            {field.value &&
                              (() => {
                                const selectedGame = games.find(
                                  g => g.id === field.value,
                                );
                                if (selectedGame) {
                                  const homeTeam =
                                    selectedGame.competitions?.competitors?.find(
                                      c => c.homeAway === "home",
                                    );
                                  const awayTeam =
                                    selectedGame.competitions?.competitors?.find(
                                      c => c.homeAway === "away",
                                    );
                                  return homeTeam && awayTeam
                                    ? `${awayTeam.team.abbreviation} @ ${homeTeam.team.abbreviation}`
                                    : selectedGame.shortName ||
                                        selectedGame.name;
                                }
                                return null;
                              })()}
                          </SelectValue>
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {[...games]
                          .sort(
                            (a, b) =>
                              new Date(a.date).getTime() -
                              new Date(b.date).getTime(),
                          )
                          .map(game => {
                            const homeTeam =
                              game.competitions?.competitors?.find(
                                c => c.homeAway === "home",
                              );
                            const awayTeam =
                              game.competitions?.competitors?.find(
                                c => c.homeAway === "away",
                              );
                            const gameDisplay =
                              homeTeam && awayTeam
                                ? `${awayTeam.team.abbreviation} @ ${homeTeam.team.abbreviation}`
                                : game.shortName || game.name;

                            // Format the date and time
                            const gameDate = new Date(game.date);
                            const dateOptions: Intl.DateTimeFormatOptions = {
                              weekday: "short",
                              month: "short",
                              day: "numeric",
                            };
                            const timeOptions: Intl.DateTimeFormatOptions = {
                              hour: "numeric",
                              minute: "2-digit",
                              timeZoneName: "short",
                            };
                            const formattedDate = gameDate.toLocaleDateString(
                              "en-US",
                              dateOptions,
                            );
                            const formattedTime = gameDate.toLocaleTimeString(
                              "en-US",
                              timeOptions,
                            );

                            return (
                              <SelectItem key={game.id} value={game.id}>
                                <div className="flex flex-col">
                                  <span className="font-medium">
                                    {gameDisplay}
                                  </span>
                                  <span className="text-xs text-muted-foreground">
                                    {formattedDate} at {formattedTime}
                                  </span>
                                </div>
                              </SelectItem>
                            );
                          })}
                      </SelectContent>
                    </Select>

                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-2 gap-3 items-start">
              {/* Box Cost */}
              <FormField
                control={form.control}
                name="boxCost"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Box Cost</FormLabel>
                    <FormControl>
                      <Input
                        className="h-11 tabular-nums"
                        inputMode="decimal"
                        placeholder="10.00"
                        {...field}
                      />
                    </FormControl>
                    <CostEstimate
                      control={form.control}
                      token={selectedToken}
                    />
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Currency */}
              <FormField
                control={form.control}
                name="currency"
                render={() => (
                  <FormItem>
                    <FormLabel>Currency</FormLabel>
                    <FormControl>
                      <Button
                        className="w-full min-w-0 justify-between h-11 px-2"
                        type="button"
                        variant="outline"
                        onClick={() => setTokenPickerOpen(true)}
                      >
                        {selectedToken ? (
                          <div className="flex min-w-0 items-center gap-2">
                            <CurrencyIcon selectedToken={selectedToken} />
                            <span className="truncate">
                              {selectedToken.symbol}
                            </span>
                          </div>
                        ) : (
                          <span className="text-muted-foreground">Select</span>
                        )}
                        <ChevronDown className="size-4 shrink-0" />
                      </Button>
                    </FormControl>

                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <GridTotal control={form.control} token={selectedToken} />

            {/* Payout Strategy Selection */}
            <FormField
              control={form.control}
              name="payoutStrategy"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Payout Strategy</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full min-w-0 min-h-11 text-left whitespace-normal">
                        <SelectValue>
                          {field.value === PayoutStrategyType.QUARTERS_ONLY
                            ? "Quarters Only"
                            : "Score Changes + Quarters"}
                        </SelectValue>
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value={PayoutStrategyType.QUARTERS_ONLY}>
                        <div className="flex flex-col">
                          <span className="font-medium">Quarters Only</span>
                          <span className="text-xs text-muted-foreground">
                            Q1: 15% • Q2: 20% • Q3: 15% • Q4: 50%
                          </span>
                        </div>
                      </SelectItem>
                      <SelectItem value={PayoutStrategyType.SCORE_CHANGES}>
                        <div className="flex flex-col">
                          <span className="font-medium">
                            Score Changes + Quarters
                          </span>
                          <span className="text-xs text-muted-foreground">
                            50% for score changes • 50% for quarters
                          </span>
                        </div>
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  <FormDescription className="text-xs">
                    {field.value === PayoutStrategyType.QUARTERS_ONLY
                      ? "Claim after each quarter: Q1 15%, Q2 20%, Q3 15%, Q4 50%."
                      : "Half goes to score changes and half to quarters. Claim after the game ends."}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <Button
                className="h-11"
                type="button"
                variant="outline"
                onClick={() => router.push("/join")}
              >
                Cancel
              </Button>
              <TransactionButton
                className="!min-h-11 !w-full sm:!w-auto !bg-primary !text-primary-foreground !font-semibold"
                transaction={createContestCreationTx}
                onError={error => {
                  toast.error("Failed to create contest", {
                    description:
                      error.message ||
                      "An error occurred while creating the contest.",
                  });
                }}
                onTransactionConfirmed={async receipt => {
                  try {
                    // Filter logs for our contract address
                    const contractLogs = receipt.logs.filter(
                      log =>
                        log.address.toLowerCase() ===
                        contestContract.address.toLowerCase(),
                    );

                    // ContestCreated event has signature: event ContestCreated(uint256 indexed contestId, address indexed creator)
                    // The contestId is in topics[1] as an indexed parameter
                    const contestCreatedLog = contractLogs.find(
                      log => log.topics && log.topics.length >= 2,
                    );

                    if (contestCreatedLog && contestCreatedLog.topics[1]) {
                      // Decode the contestId from the second topic (topics[1])
                      // It's a uint256, so we can convert the hex string to bigint
                      const contestId = BigInt(contestCreatedLog.topics[1]);

                      toast.success("Contest created successfully!", {
                        description: "Your contest has been created onchain.",
                      });

                      // Clear the server-side browse list so the new
                      // contest is listed immediately, then the client cache
                      await fetch(`/api/contest/${contestId}/refresh`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ chainId: chain.id }),
                      }).catch(error =>
                        console.warn("Failed to refresh contest list:", error),
                      );
                      await queryClient.invalidateQueries({
                        queryKey: queryKeys.boxesContests(),
                      });

                      // Reset form
                      resetContest();

                      // Redirect to the new contest page
                      router.push(`/contest/${contestId}`);
                    } else {
                      console.error(
                        "ContestCreated event not found in receipt",
                        "Contract logs:",
                        contractLogs,
                      );
                      toast.success("Contest created successfully!");
                      resetContest();
                    }
                  } catch (error) {
                    console.error(
                      "Error processing transaction receipt:",
                      error,
                    );
                    toast.success("Contest created successfully!");
                    resetContest();
                  }
                }}
              >
                Create Contest
              </TransactionButton>
            </div>
          </form>
        </Form>
      </CardContent>

      {/* Token Picker Modal */}
      <TokenPicker
        open={tokenPickerOpen}
        selectedTokenAddress={selectedToken?.address}
        onOpenChange={setTokenPickerOpen}
        onTokenSelect={token => {
          setSelectedToken(token);
          form.setValue("currency", token.address, { shouldValidate: true });
        }}
      />
    </Card>
  );
}
