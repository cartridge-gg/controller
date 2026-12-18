import { useCallback, useEffect, useMemo, useRef } from "react";
import { useParams } from "react-router-dom";
import {
  LayoutContent,
  LayoutFooter,
  Button,
  ActivityTokenCard,
  ERC20Detail,
  ERC20Header,
  PaperPlaneIcon,
  Skeleton,
  Thumbnail,
  useDisclosure,
  UsdColorIcon,
  ActivityTokenCardAction,
  AdvancedLink,
} from "@cartridge/controller-ui";

import { useData } from "@/hooks/data";
import {
  getDate,
  isPublicChain,
  useCreditBalance,
} from "@cartridge/controller-ui/utils";
// import { useNavigation } from "@/context/navigation";
import { useExplorer } from "@/hooks/explorer";
import { constants, getChecksumAddress } from "starknet";
import { useAccount, useUsernames } from "@/hooks/account";
import { useCreditsHistory } from "@/hooks/credits-history";
import {
  CreditsHistoryTransactionType,
  CreditsPaymentMethod,
} from "@/utils/api";
import { useToken } from "@/hooks/token";
import { useConnection } from "@/hooks/connection";
import { useVersion } from "@/hooks/version";
import { EmptyState, LoadingState } from "@/components/activity";
import { SendTokenDrawer } from "./send/send-drawer";
import { useCreditsContext } from "@/components/credits/provider";
import { formatCredits } from "@/utils/credits";
import { useAdvancedView } from "@/hooks/features";
import { CREDITS_DEPOSIT_ENABLED } from "@/components/connect/create/signup";

export function Token() {
  const { address } = useParams<{ address: string }>();

  switch (address) {
    case "credit":
      return <Credits />;
    default:
      return <ERC20 />;
  }
}

export const CREDITS_DESCRIPTION =
  "USD Credits are an account balance that can be used to pay for games and purchases.";

const PAYMENT_METHOD_LABELS: Record<CreditsPaymentMethod, string> = {
  [CreditsPaymentMethod.Card]: "Card",
  [CreditsPaymentMethod.Crypto]: "Wallet",
  [CreditsPaymentMethod.Free]: "Free",
  [CreditsPaymentMethod.Credits]: "Credits",
  [CreditsPaymentMethod.Withdrawal]: "Withdrawal",
};

function Credits() {
  const advancedView = useAdvancedView();
  // TODO: Get parent from keychain connection if needed
  // const { navigate } = useNavigation();
  const account = useAccount();
  const username = account?.username || "";
  const { initiateCreditsDeposit } = useCreditsContext();
  const credit = useCreditBalance({
    username,
    interval: 30000,
  });
  const {
    items: history,
    status: historyStatus,
    refetch: refetchHistory,
  } = useCreditsHistory();

  // Every balance movement (deposit landing, purchase debit, refund) writes a
  // history row, so refetch the list whenever the balance changes. The balance
  // is the one signal shared by every flow: the deposit drawer's completion
  // refetches the same ['Credit'] query this screen polls (interval above), so
  // a deposit made from here — or from the navigation header — shows up
  // without coupling the history to any particular flow.
  const balanceValue = credit.balance.value;
  const prevBalanceRef = useRef<bigint | undefined>(undefined);
  useEffect(() => {
    if (credit.isLoading) return;
    if (
      prevBalanceRef.current !== undefined &&
      prevBalanceRef.current !== balanceValue
    ) {
      refetchHistory();
    }
    prevBalanceRef.current = balanceValue;
  }, [balanceValue, credit.isLoading, refetchHistory]);

  const entries = useMemo<
    {
      id: string;
      transactionHash?: string | null;
      amount: string;
      value: string;
      action: ActivityTokenCardAction;
      item: string;
      date: string;
      timestamp: number;
    }[]
  >(() => {
    return history.map((item) => {
      const timestamp = new Date(item.createdAt).getTime();
      const amount = formatCredits(item.amount, 0);
      const isDeposit =
        item.transactionType === CreditsHistoryTransactionType.Credit;
      return {
        id: item.id,
        transactionHash: item.transactionHash,
        amount: `${amount.formatted} USD`,
        value: `$${amount.usd.toFixed(2)}`,
        action: isDeposit
          ? "deposit"
          : item.paymentMethod === CreditsPaymentMethod.Free
            ? "claimed"
            : "spend",
        item: isDeposit
          ? PAYMENT_METHOD_LABELS[item.paymentMethod]
          : item.comment || (advancedView ? "Network Fee" : "Processing fee"),
        date: getDate(timestamp),
        timestamp,
      };
    });
  }, [advancedView, history]);

  // Show loading state while credits are being fetched
  if (credit.balance.value === undefined) {
    return <CreditsLoadingState />;
  }

  const format = formatCredits(credit.balance.value);

  return (
    <>
      <LayoutContent>
        <div className="flex gap-4 items-center">
          <Thumbnail icon={<UsdColorIcon size="auto" />} size="lg" rounded />
          <div className="flex flex-col gap-0">
            <p className="text-foreground-100 text-lg/6 font-semibold">{`${format.formatted} USD`}</p>
            <p className="text-foreground-300 text-xs">{`$${format.usd.toFixed(2)}`}</p>
          </div>
        </div>

        <div className="p-3 text-xs bg-background-200 text-foreground-300 rounded">
          {CREDITS_DESCRIPTION}
        </div>

        {historyStatus === "loading" ? (
          <LoadingState rowCount={2} />
        ) : historyStatus === "error" || !entries.length ? (
          <EmptyState />
        ) : (
          <div className="flex flex-col gap-2">
            {Object.entries(
              entries.reduce(
                (acc, entry) => {
                  if (!acc[entry.date]) {
                    acc[entry.date] = [];
                  }
                  acc[entry.date].push(entry);
                  return acc;
                },
                {} as Record<string, typeof entries>,
              ),
            ).map(([date, items]) => (
              <div key={date} className="flex flex-col gap-2">
                <p className="text-foreground-400 text-xs font-bold uppercase py-2">
                  {date}
                </p>
                {items.map((item) => (
                  <ActivityTokenCard
                    key={item.id}
                    amount={item.amount}
                    value={item.value}
                    address={account?.address ?? "0x1"}
                    item={item.item}
                    image={<UsdColorIcon size="auto" />}
                    action={item.action}
                    timestamp={item.timestamp}
                  />
                ))}
              </div>
            ))}
          </div>
        )}
      </LayoutContent>

      {CREDITS_DEPOSIT_ENABLED && (
        <LayoutFooter className="gap-4">
          <Button
            onClick={() => {
              initiateCreditsDeposit();
              // navigate("/funding/deposit");
            }}
          >
            Deposit
          </Button>
        </LayoutFooter>
      )}
    </>
  );
}

const CreditsLoadingState = () => {
  return (
    <>
      <LayoutContent className="select-none h-full overflow-hidden">
        {/* Credits header skeleton */}
        <div className="flex gap-4 items-center">
          <Skeleton className="w-16 h-16 rounded-full bg-background-300 animate-pulse" />
          <Skeleton className="h-6 w-40 rounded bg-background-300 animate-pulse" />
        </div>

        {/* Credits info skeleton */}
        <div className="flex gap-1 bg-background-125 border border-background-200 px-3 py-2.5 rounded">
          <Skeleton className="w-5 h-5 rounded bg-background-300 animate-pulse" />
          <div className="flex flex-col gap-1 px-1 flex-1">
            <Skeleton className="h-3 w-full rounded bg-background-300 animate-pulse" />
            <Skeleton className="h-3 w-3/4 rounded bg-background-300 animate-pulse" />
          </div>
        </div>
      </LayoutContent>

      <LayoutFooter className="gap-4">
        <Skeleton className="h-11 w-full rounded bg-background-300 animate-pulse" />
      </LayoutFooter>
    </>
  );
};

function ERC20() {
  const { address } = useParams<{ address: string }>();
  const account = useAccount();
  const accountAddress = account?.address || "";
  const { controller } = useConnection();
  const explorer = useExplorer();
  const { transfers, status } = useData();
  const { isControllerGte } = useVersion();

  const chainId = constants.StarknetChainId.SN_MAIN; // Use mainnet as default
  const { token } = useToken({ tokenAddress: address! });

  const compatibility = useMemo(() => {
    return isControllerGte("0.5.6");
  }, [isControllerGte]);

  const addresses = useMemo<string[]>(() => {
    const accounts =
      transfers?.transfers?.items.flatMap((item) =>
        item.transfers.reduce(
          (acc, item) => [
            ...acc,
            `0x${BigInt(item.fromAddress).toString(16)}`,
            `0x${BigInt(item.toAddress).toString(16)}`,
          ],
          [] as string[],
        ),
      ) ?? [];
    return Array.from(new Set(accounts));
  }, [transfers]);
  const { getUsername } = useUsernames({ addresses });

  const txs = useMemo(() => {
    if (!transfers || !token?.metadata?.image) {
      return [];
    }

    return transfers.transfers?.items?.flatMap((edge) => {
      return edge.transfers
        .filter(({ tokenId }) => !tokenId)
        .map((transfer, i) => {
          const value = `${(
            BigInt(transfer.amount) / BigInt(10 ** Number(transfer.decimals))
          ).toString()} ${transfer.symbol}`;
          const timestamp = new Date(transfer.executedAt).getTime();
          const date = getDate(timestamp);
          const image = token.metadata.image;
          return {
            key: `${transfer.transactionHash}-${transfer.eventId}-${i}`,
            transactionHash: transfer.transactionHash,
            amount: value,
            to: transfer.toAddress,
            toUsername: getUsername(transfer.toAddress),
            from: transfer.fromAddress,
            fromUsername: getUsername(transfer.fromAddress),
            contractAddress: transfer.contractAddress,
            symbol: transfer.symbol,
            eventId: transfer.eventId,
            date: date,
            timestamp,
            image,
            action:
              getChecksumAddress(transfer.fromAddress) ===
              getChecksumAddress(accountAddress)
                ? "send"
                : ("receive" as "send" | "receive"),
          };
        });
    });
  }, [transfers, accountAddress, getUsername, token?.metadata?.image]);

  const to = useCallback(
    (transactionHash: string) => {
      return explorer.transaction(transactionHash);
    },
    [explorer],
  );

  const sendTokenDisclosure = useDisclosure();

  if (!token) {
    return null;
  }

  return (
    <>
      <LayoutContent>
        <ERC20Header token={token} />

        <ERC20Detail
          token={token}
          isPublicChain={isPublicChain(chainId || "")}
          chainId={chainId as constants.StarknetChainId}
        />

        {status === "loading" ? (
          <LoadingState rowCount={2} />
        ) : status === "error" || !txs.length ? (
          <EmptyState />
        ) : (
          <div className="flex flex-col gap-2">
            {Object.entries(
              txs
                .filter((tx) => tx?.symbol === token.metadata.symbol)
                .reduce(
                  (acc, tx) => {
                    if (!acc[tx.date]) {
                      acc[tx.date] = [];
                    }
                    acc[tx.date].push(tx);
                    return acc;
                  },
                  {} as Record<string, typeof txs>,
                ),
            ).map(([date, transactions]) => (
              <div key={date} className="flex flex-col gap-2">
                <p className="text-foreground-400 text-xs font-bold uppercase py-2">
                  {date}
                </p>
                {transactions.map((item) => (
                  <AdvancedLink
                    key={item.key}
                    href={to(item.transactionHash)}
                    target="_blank"
                  >
                    <ActivityTokenCard
                      amount={item.amount}
                      // no price available from the oracle for $PAPER
                      value=""
                      address={item.action === "send" ? item.to : item.from}
                      username={
                        item.action === "send"
                          ? item.toUsername
                          : item.fromUsername
                      }
                      image={token.metadata.image!}
                      action={item.action}
                      timestamp={item.timestamp}
                    />
                  </AdvancedLink>
                ))}
              </div>
            ))}
          </div>
        )}
      </LayoutContent>

      {compatibility && controller && (
        <LayoutFooter className="p-4">
          <Button
            className="w-full space-x-2"
            onClick={() => sendTokenDisclosure.onOpen()}
          >
            <PaperPlaneIcon variant="solid" />
            Send
          </Button>
        </LayoutFooter>
      )}

      <SendTokenDrawer
        disclosure={sendTokenDisclosure}
        tokenAddress={address ?? "0x0"}
      />
    </>
  );
}
