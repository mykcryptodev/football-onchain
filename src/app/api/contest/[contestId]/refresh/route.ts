import { NextRequest, NextResponse } from "next/server";

import { chain, contests } from "@/constants";
import {
  getContestCacheKey,
  getContestsListCacheKey,
  redis,
  safeRedisOperation,
} from "@/lib/redis";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ contestId: string }> },
) {
  const resolvedParams = await params;
  const contestId = resolvedParams.contestId;

  if (!contestId) {
    return NextResponse.json(
      { error: "Contest ID is required" },
      { status: 400 },
    );
  }

  if (!redis) {
    return NextResponse.json({
      refreshed: false,
      reason: "Redis not configured",
    });
  }

  let chainId = chain.id;
  try {
    const body = await request.json();
    if (body?.chainId && typeof body.chainId === "number") {
      chainId = body.chainId;
    }
  } catch (error) {
    console.warn("Failed to parse refresh request body:", error);
  }

  const cacheKey = getContestCacheKey(contestId, chainId);
  // The browse list caches box counts and contest membership too; clear it so
  // new contests and claims show up immediately. Same key /api/contests uses.
  const listKey = `${getContestsListCacheKey(chainId)}:${contests[chainId as keyof typeof contests]}`;
  const redisClient = redis;
  await safeRedisOperation(() => redisClient.del(cacheKey, listKey), null);

  return NextResponse.json({ refreshed: true });
}
