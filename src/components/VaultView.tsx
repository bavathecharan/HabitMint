import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Copy,
  Landmark,
  HeartHandshake,
  Search,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import {
  BrandCatalogItem,
  BrandCategory,
  GiftCard,
  TransactionRecord,
  UserProfile,
} from '../types';
import {
  BRAND_CATALOG,
  BRAND_CATEGORIES,
  VAULT_DOLLAR_AMOUNTS,
} from '../data/catalog';
import {
  calculateBrandPointsCost,
  calculateGiftCardCreditsAwarded,
} from '../utils/habitMath';
import { BrandLogo } from './BrandLogo';

interface VaultViewProps {
  profile: UserProfile;
  giftCards: GiftCard[];
  transactions: TransactionRecord[];
  isGuest: boolean;
  onRequireAuth: () => void;
  onRedeemBrand: (brand: BrandCatalogItem, dollarValue: number) => Promise<GiftCard>;
  onDirectBankPayout: (payload: {
    accountHolder: string;
    routingOrBsb: string;
    accountNumber: string;
    amountDollars: number;
  }) => Promise<{ receiptRef: string; maskedAccount: string; amountDollars: number }>;
}

export const VaultView: React.FC<VaultViewProps> = ({
  profile,
  giftCards,
  transactions,
  isGuest,
  onRequireAuth,
  onRedeemBrand,
  onDirectBankPayout,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | BrandCategory>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeBrand, setActiveBrand] = useState<BrandCatalogItem | null>(null);
  const [selectedAmount, setSelectedAmount] = useState<number>(25);
  const [customBankAmount, setCustomBankAmount] = useState<number>(25);
  const [accountHolder, setAccountHolder] = useState('');
  const [routingOrBsb, setRoutingOrBsb] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filteredBrands = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return BRAND_CATALOG.filter((b) => {
      if (selectedCategory !== 'ALL' && b.category !== selectedCategory) return false;
      if (q && !b.name.toLowerCase().includes(q) && !b.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [selectedCategory, searchQuery]);

  const wipeLocalBankFields = () => {
    setAccountHolder('');
    setRoutingOrBsb('');
    setAccountNumber('');
  };

  const handleOpenBrand = (brand: BrandCatalogItem) => {
    setFeedback(null);
    setSelectedAmount(25);
    setCustomBankAmount(25);
    wipeLocalBankFields();
    setActiveBrand(brand);
  };

  const handleCloseModal = () => {
    wipeLocalBankFields();
    setActiveBrand(null);
    setFeedback(null);
  };

  useEffect(() => {
    if (!activeBrand) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        wipeLocalBankFields();
        setActiveBrand(null);
        setFeedback(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeBrand]);

  const handleSubmitRedeem = async () => {
    if (!activeBrand) return;
    if (isGuest) {
      onRequireAuth();
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      if (activeBrand.isBankTransfer) {
        const res = await onDirectBankPayout({
          accountHolder,
          routingOrBsb,
          accountNumber,
          amountDollars: customBankAmount,
        });
        // Immediately wipe sensitive form fields from React memory
        wipeLocalBankFields();
        setFeedback({
          ok: true,
          text: `Cash payout of $${res.amountDollars} dispatched to ${res.maskedAccount} (${res.receiptRef}). All bank details wiped.`,
        });
      } else {
        const card = await onRedeemBrand(activeBrand, selectedAmount);
        setFeedback({
          ok: true,
          text: activeBrand.isCharity
            ? `Thank you! $${selectedAmount} donated to ${activeBrand.name}. +$${card.initialCredits.toFixed(2)} credits added back. Receipt sent to ${card.deliveredToEmail || profile.linkedPrimaryEmail || profile.email}.`
            : `Minted ${card.title}! Code: ${card.code} · Delivered to personal email: ${card.deliveredToEmail || profile.linkedPrimaryEmail || profile.email}.`,
        });
      }
    } catch (err) {
      wipeLocalBankFields();
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to complete redemption.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const copyCode = async (id: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Summary */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-[#151922] border border-white/[0.08] rounded-xl p-5">
        <div>
          <h2 className="text-xl font-semibold text-[#F1F5F9] font-display">
            Gift Card Vault, Cash Payouts &amp; Charities
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Redeem $5–$500 across {BRAND_CATALOG.length} brands (100 pts = $1). Charities return 20% in credits.
            Purchases deliver to{' '}
            <span className="text-slate-200 font-medium">
              {profile.linkedPrimaryEmail || profile.email}
            </span>
            .
          </p>
        </div>
        <div className="flex items-center gap-5 tabular-nums">
          <div>
            <div className="text-xs text-slate-400">Available Points</div>
            <div className="text-lg font-semibold text-[#F59E0B] font-mono">
              {profile.pointsBalance.toLocaleString()} pts
            </div>
          </div>
          <div className="h-8 w-px bg-white/10" />
          <div>
            <div className="text-xs text-slate-400">Vault Credits</div>
            <div className="text-lg font-semibold text-[#10B981] font-mono">
              ${profile.creditsBalance.toFixed(2)}
            </div>
          </div>
        </div>
      </div>

      {/* Category & Search Controls */}
      <div className="space-y-3">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Nike, Steam, Coles, Direct Bank Transfer, UNICEF..."
            className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-[#151922] border border-white/[0.08] text-sm text-[#F1F5F9] placeholder:text-slate-500 focus:outline-none focus:border-[#8B5CF6]"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCategory('ALL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              selectedCategory === 'ALL'
                ? 'bg-[#8B5CF6] text-white'
                : 'bg-[#151922] text-slate-400 hover:text-[#F1F5F9] border border-white/[0.06]'
            }`}
          >
            All ({BRAND_CATALOG.length})
          </button>
          {BRAND_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                selectedCategory === cat
                  ? 'bg-[#8B5CF6] text-white'
                  : 'bg-[#151922] text-slate-400 hover:text-[#F1F5F9] border border-white/[0.06]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Brand Catalog Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
        {filteredBrands.map((brand) => {
          const isHalfPrice = profile.premiumActive && profile.halfPriceBrandId === brand.id;
          const minCost = calculateBrandPointsCost(
            5,
            brand.id,
            profile.premiumActive,
            profile.halfPriceBrandId
          );

          return (
            <motion.button
              key={brand.id}
              type="button"
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.99 }}
              transition={{ duration: 0.16 }}
              onClick={() => handleOpenBrand(brand)}
              className="text-left bg-[#151922] border border-white/[0.08] hover:border-[#8B5CF6]/60 rounded-xl p-4 transition-colors flex flex-col justify-between gap-3"
            >
              <div className="flex items-start gap-3">
                <BrandLogo
                  name={brand.name}
                  logoUrl={brand.logoUrl}
                  secondaryLogoUrl={brand.secondaryLogoUrl}
                  monogram={brand.monogram}
                  accentHex={brand.accentHex}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-[#F1F5F9] truncate">{brand.name}</div>
                  <div className="text-xs text-slate-400 mt-0.5 truncate">{brand.category}</div>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs pt-2 border-t border-white/[0.06] tabular-nums">
                <span className="text-slate-300 font-mono">From {minCost.toLocaleString()} pts</span>
                {brand.isBankTransfer ? (
                  <span className="text-[#10B981] font-medium">Instant Cash</span>
                ) : brand.isCharity ? (
                  <span className="text-[#10B981] font-medium">20% Credits Back</span>
                ) : isHalfPrice ? (
                  <span className="text-[#F59E0B] font-medium">50% Off Pro</span>
                ) : (
                  <span className="text-slate-400">$5–$500</span>
                )}
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* My Vault Cards & Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#151922] border border-white/[0.08] rounded-xl p-5 space-y-4">
          <h3 className="text-base font-semibold text-[#F1F5F9] font-display">
            My Redeemed Gift Cards ({giftCards.length})
          </h3>
          {giftCards.length === 0 ? (
            <p className="text-xs text-slate-400">
              No gift cards redeemed yet. Select any brand above to mint a digital card.
            </p>
          ) : (
            <div className="space-y-3">
              {giftCards.map((card) => (
                <div
                  key={card.id}
                  className="bg-[#0B0D11] border border-white/[0.07] rounded-lg p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#F1F5F9] truncate">{card.title}</div>
                    <div className="text-xs text-slate-400 mt-0.5 tabular-nums truncate">
                      {card.brandCategory} · ${card.remainingCredits.toFixed(2)} credits · {card.status}
                      {card.deliveredToEmail ? ` · Sent to ${card.deliveredToEmail}` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyCode(card.id, card.code)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white/5 hover:bg-white/10 text-xs font-mono text-[#F1F5F9] shrink-0"
                  >
                    {copiedId === card.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#10B981]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-slate-400" />
                        {card.code}
                      </>
                    )}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-[#151922] border border-white/[0.08] rounded-xl p-5 space-y-4">
          <h3 className="text-base font-semibold text-[#F1F5F9] font-display">
            Recent Vault &amp; Points Ledger
          </h3>
          {transactions.length === 0 ? (
            <p className="text-xs text-slate-400">No transactions recorded yet.</p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {transactions.slice(0, 8).map((tx) => (
                <div key={tx.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="text-slate-200 truncate">{tx.description}</div>
                    <div className="text-slate-500 mt-0.5">
                      {tx.type}
                      {tx.receiptRef ? ` · ${tx.receiptRef}` : ''}
                    </div>
                  </div>
                  <div
                    className={`font-mono tabular-nums shrink-0 ${
                      tx.amount >= 0 ? 'text-[#10B981]' : 'text-[#F59E0B]'
                    }`}
                  >
                    {tx.amount >= 0 ? `+${tx.amount}` : tx.amount} pts
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Redemption / Bank Payout Modal */}
      <AnimatePresence>
        {activeBrand && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={handleCloseModal}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg bg-[#151922] border border-white/10 rounded-xl p-6 space-y-5 shadow-2xl"
            >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <BrandLogo
                  name={activeBrand.name}
                  logoUrl={activeBrand.logoUrl}
                  secondaryLogoUrl={activeBrand.secondaryLogoUrl}
                  monogram={activeBrand.monogram}
                  accentHex={activeBrand.accentHex}
                  sizeClass="w-12 h-12"
                />
                <div>
                  <h3 className="text-lg font-semibold text-[#F1F5F9] font-display">
                    {activeBrand.name}
                  </h3>
                  <p className="text-xs text-slate-400">{activeBrand.description}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseModal}
                className="p-2 rounded-lg text-slate-400 hover:text-[#F1F5F9] hover:bg-white/5"
                aria-label="Close redemption modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {activeBrand.isBankTransfer ? (
              <div className="space-y-4">
                <div className="bg-[#0B0D11] border border-[#10B981]/30 rounded-lg p-3 text-xs text-slate-300 flex items-start gap-2.5">
                  <Landmark className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                  <span>
                    Zero-storage ephemeral transfer: your routing/BSB and account number are verified
                    in memory, never stored in Firestore or browser storage, and immediately wiped.
                  </span>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs text-slate-300 mb-1.5">
                    <span>Cash Payout Amount ($5–$500)</span>
                    <span className="font-mono text-[#F59E0B] tabular-nums">
                      ${customBankAmount} ({(customBankAmount * 100).toLocaleString()} pts)
                    </span>
                  </div>
                  <input
                    type="number"
                    min={5}
                    max={500}
                    value={customBankAmount}
                    onChange={(e) =>
                      setCustomBankAmount(Math.min(500, Math.max(5, Number(e.target.value) || 5)))
                    }
                    className="w-full px-3.5 py-2 rounded-lg bg-[#0B0D11] border border-white/10 text-sm text-[#F1F5F9] font-mono tabular-nums focus:outline-none focus:border-[#10B981]"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3">
                  <input
                    type="text"
                    autoComplete="off"
                    value={accountHolder}
                    onChange={(e) => setAccountHolder(e.target.value)}
                    placeholder="Account Holder Full Name"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D11] border border-white/10 text-sm text-[#F1F5F9] placeholder:text-slate-500 focus:outline-none focus:border-[#10B981]"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="text"
                      autoComplete="off"
                      value={routingOrBsb}
                      onChange={(e) => setRoutingOrBsb(e.target.value)}
                      placeholder="BSB / Routing (6-9 digits)"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D11] border border-white/10 text-sm text-[#F1F5F9] font-mono placeholder:text-slate-500 focus:outline-none focus:border-[#10B981]"
                    />
                    <input
                      type="password"
                      autoComplete="off"
                      value={accountNumber}
                      onChange={(e) => setAccountNumber(e.target.value)}
                      placeholder="Account Number"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D11] border border-white/10 text-sm text-[#F1F5F9] font-mono placeholder:text-slate-500 focus:outline-none focus:border-[#10B981]"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs text-slate-300 mb-2">
                    Select Denomination ($5–$500)
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {VAULT_DOLLAR_AMOUNTS.map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setSelectedAmount(amt)}
                        className={`py-2 rounded-lg text-xs font-mono tabular-nums border transition-colors ${
                          selectedAmount === amt
                            ? 'bg-[#8B5CF6] border-[#8B5CF6] text-white'
                            : 'bg-[#0B0D11] border-white/[0.08] text-slate-300 hover:border-white/25'
                        }`}
                      >
                        ${amt}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="bg-[#0B0D11] border border-white/[0.08] rounded-lg p-3.5 space-y-1.5 text-xs tabular-nums">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Points Required</span>
                    <span className="font-mono text-[#F59E0B] font-semibold">
                      {calculateBrandPointsCost(
                        selectedAmount,
                        activeBrand.id,
                        profile.premiumActive,
                        profile.halfPriceBrandId
                      ).toLocaleString()}{' '}
                      pts
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">
                      {activeBrand.isCharity ? '20% Charity Credits Back' : 'Credits Added to Account'}
                    </span>
                    <span className="font-mono text-[#10B981] font-semibold">
                      +$
                      {calculateGiftCardCreditsAwarded(
                        selectedAmount,
                        profile.premiumActive,
                        Boolean(activeBrand.isCharity)
                      ).toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {feedback && (
              <div
                className={`rounded-lg p-3 text-xs flex items-start gap-2 ${
                  feedback.ok
                    ? 'bg-[#10B981]/15 border border-[#10B981]/40 text-[#10B981]'
                    : 'bg-rose-500/15 border border-rose-500/40 text-rose-300'
                }`}
              >
                {feedback.ok ? (
                  <Sparkles className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={handleCloseModal}
                className="px-4 py-2 rounded-lg text-sm text-slate-300 hover:text-[#F1F5F9] hover:bg-white/5"
              >
                Close
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmitRedeem}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-sm font-medium transition-colors disabled:opacity-50"
              >
                {activeBrand.isCharity && <HeartHandshake className="w-4 h-4" />}
                {submitting
                  ? 'Processing...'
                  : activeBrand.isBankTransfer
                    ? `Send $${customBankAmount} Cash Payout`
                    : activeBrand.isCharity
                      ? `Donate $${selectedAmount}`
                      : `Mint $${selectedAmount} Card`}
              </button>
            </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
