"use client";

import { Bot, Grid3X3, ListChecks, Trophy } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useTheme } from "next-themes";
import { Suspense } from "react";
import { ConnectButton, darkTheme, lightTheme } from "thirdweb/react";
import { createWallet, inAppWallet } from "thirdweb/wallets";

import { appDescription, appName, chain, usdc } from "@/constants";
import { useDisplayToken } from "@/providers/DisplayTokenProvider";
import { client } from "@/providers/Thirdweb";

import { ModeToggle } from "./mode-toggle";

function NavigationLinks({ mobile = false }: { mobile?: boolean }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isMyPicks =
    pathname === "/pickem" && searchParams.get("tab") === "my-pickems";
  const links = [
    {
      href: "/pickem",
      label: "Pick’em",
      icon: Trophy,
      active: pathname.startsWith("/pickem") && !isMyPicks,
    },
    {
      href: "/pickem?tab=my-pickems",
      label: "My picks",
      icon: ListChecks,
      active: isMyPicks,
    },
    {
      href: "/join",
      label: "Squares",
      icon: Grid3X3,
      active:
        pathname === "/join" ||
        pathname.startsWith("/contest/") ||
        pathname.startsWith("/contests/"),
    },
    {
      href: "/bankr-skill",
      label: "Bankr skill",
      icon: Bot,
      active: pathname === "/bankr-skill",
    },
  ];
  return (
    <div
      className={
        mobile
          ? "grid grid-cols-4 gap-1 px-2 pb-2 md:hidden"
          : "hidden items-center gap-1 md:flex"
      }
    >
      {links.map(link => (
        <Link
          key={link.href}
          aria-current={link.active ? "page" : undefined}
          href={link.href}
          className={
            mobile
              ? "flex min-h-[46px] flex-col items-center justify-center gap-1 rounded-xl text-[12px] font-semibold text-muted-foreground transition-colors active:bg-secondary aria-[current=page]:bg-primary/10 aria-[current=page]:text-primary"
              : "rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-card hover:text-foreground aria-[current=page]:bg-secondary aria-[current=page]:text-primary"
          }
        >
          {mobile && <link.icon aria-hidden="true" className="size-[18px]" />}
          {link.label}
        </Link>
      ))}
    </div>
  );
}

export function WalletButton({ checkout = false }: { checkout?: boolean }) {
  const { resolvedTheme } = useTheme();
  const { tokenAddress } = useDisplayToken();

  const wallets = [
    inAppWallet({
      auth: {
        options: ["x", "telegram", "coinbase", "google", "email", "phone"],
      },
    }),
    createWallet("com.coinbase.wallet"),
    createWallet("io.metamask"),
    createWallet("me.rainbow"),
    createWallet("app.phantom"),
  ];

  return (
    <ConnectButton
      autoConnect={checkout ? false : undefined}
      chain={chain}
      client={client}
      wallets={wallets}
      appMetadata={{
        name: appName,
        description: appDescription,
        logoUrl: `${process.env.NEXT_PUBLIC_APP_URL ?? "https://bankrball.com"}/icon.png`,
      }}
      connectButton={{
        label: checkout ? "Log in to claim" : "Log in",
        className: "!h-[44px] !min-w-0 !rounded-xl !px-5 !font-semibold",
      }}
      connectModal={{
        title: `Log in to ${appName}`,
        showThirdwebBranding: false,
      }}
      detailsButton={{
        className: "!h-10 !border-0 !bg-transparent !p-0 !shadow-none",
        displayBalanceToken: {
          [chain.id]: tokenAddress || usdc[chain.id],
        },
      }}
      theme={
        resolvedTheme === "dark"
          ? darkTheme({
              colors: { connectedButtonBg: "var(--background)" },
            })
          : lightTheme({
              colors: { connectedButtonBg: "var(--background)" },
            })
      }
    />
  );
}

export function Navigation() {
  return (
    <nav className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur-xl supports-[backdrop-filter]:bg-background/90">
      <div className="mx-auto flex h-16 md:h-[4.5rem] max-w-[1400px] items-center justify-between px-4 md:px-8">
        <div className="flex min-w-0 items-center gap-8 lg:gap-12">
          <Link className="group flex min-w-0 items-center gap-2.5" href="/">
            <Image
              alt=""
              className="size-9 shrink-0 transition-transform group-hover:-rotate-3"
              height={36}
              src="/icon.png"
              width={36}
            />
            <span className="truncate text-base font-extrabold tracking-[-0.035em] sm:text-lg">
              {appName}
            </span>
          </Link>

          <Suspense fallback={null}>
            <NavigationLinks />
          </Suspense>
        </div>

        <div className="flex items-center gap-2">
          <WalletButton />
          <ModeToggle />
        </div>
      </div>
      <Suspense fallback={null}>
        <NavigationLinks mobile />
      </Suspense>
    </nav>
  );
}
