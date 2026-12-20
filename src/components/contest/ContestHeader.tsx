"use client";

import { sdk } from "@farcaster/miniapp-sdk";
import { CircleHelp, Cog, Share2 } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { appName } from "@/constants";
import { useFarcasterContext } from "@/hooks/useFarcasterContext";

import { Contest } from "./types";

interface ContestHeaderProps {
  contest: Contest;
  gameStatus?: string;
  adminView?: boolean;
}

export function ContestHeader({
  contest,
  gameStatus,
  adminView = false,
}: ContestHeaderProps) {
  const { isInMiniApp } = useFarcasterContext();

  const handleShare = async () => {
    const baseUrl =
      typeof window !== "undefined"
        ? window.location.origin
        : process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    const shareUrl = `${baseUrl}/contest/${contest.id}`;
    const shareMessage = `Check out the "${contest.title}" contest on ${appName}!`;

    try {
      if (isInMiniApp) {
        const result = await sdk.actions.composeCast({
          text: shareMessage,
          embeds: [shareUrl],
        });

        if (result?.cast) {
          toast.success("Share cast created!");
        } else {
          toast.info("Share cancelled");
        }
        return;
      }

      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({
          title: contest.title,
          text: shareMessage,
          url: shareUrl,
        });
        toast.success("Thanks for sharing!");
        return;
      }

      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
        toast.success("Contest link copied to clipboard");
        return;
      }

      toast.error("Sharing is not supported on this device");
    } catch (error) {
      if ((error as Error)?.name === "AbortError") {
        toast.info("Share cancelled");
      } else {
        console.error("Error sharing contest:", error);
        toast.error("Failed to share contest");
      }
    }
  };

  return (
    <div className="mb-4 sm:mb-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
        <div className="flex min-w-0 items-start justify-between gap-3">
          <h1 className="text-2xl font-black tracking-tight [overflow-wrap:anywhere] sm:text-3xl">
            {contest.title}
          </h1>
          <Badge
            className="shrink-0 whitespace-nowrap"
            variant={
              gameStatus?.startsWith("Live") || gameStatus === "Halftime"
                ? "default"
                : "secondary"
            }
          >
            {gameStatus ??
              (contest.boxesClaimed >= 100
                ? "Full"
                : contest.boxesCanBeClaimed
                  ? "Open"
                  : "Locked")}
          </Badge>
        </div>
        <div
          className={
            adminView
              ? "grid shrink-0 grid-cols-2 gap-2"
              : "grid shrink-0 grid-cols-3 gap-2"
          }
        >
          <Button
            className="h-11"
            size="sm"
            variant="outline"
            onClick={handleShare}
          >
            <Share2 className="h-4 w-4" />
            Share
          </Button>
          <Button asChild className="h-11" size="sm" variant="outline">
            <Link href={`/contest/${contest.id}/faq`}>
              <CircleHelp className="h-4 w-4" />
              FAQ
            </Link>
          </Button>
          {!adminView && (
            <Button asChild className="h-11" size="sm" variant="outline">
              <Link href={`/contests/${contest.id}/admin`}>
                <Cog className="h-4 w-4" />
                Admin
              </Link>
            </Button>
          )}
        </div>
      </div>
      {contest.description && (
        <div className="mb-4">
          <p className="text-sm text-muted-foreground [overflow-wrap:anywhere] sm:text-lg">
            {contest.description}
          </p>
        </div>
      )}
    </div>
  );
}
