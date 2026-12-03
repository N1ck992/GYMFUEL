import type { I18n } from "./translate";

/**
 * Notifications and ledger entries are written by the database in English.
 * These helpers re-render the known shapes in the viewer's language and fall
 * back to the stored text for anything else (e.g. admin-written reasons).
 */

const after = (text: string, prefix: string) => (text.startsWith(prefix) ? text.slice(prefix.length) : null);

export function translateNotification(t: I18n["t"], n: { kind: string; title: string; body: string }) {
  const raw = { title: n.title, body: n.body };
  switch (n.kind) {
    case "welcome":
      return { title: t("n.welcome.title"), body: t("n.welcome.body") };
    case "check_in": {
      const m = n.body.match(/^You earned (\d+) points at (.+)\.$/);
      return { title: t("n.checkin.title"), body: m ? t("n.checkin.body", { n: m[1], venue: m[2] }) : n.body };
    }
    case "reward_unlocked": {
      const title = after(n.title, "New reward unlocked: ");
      const bonus = n.body.match(/^(\d+) bonus points added/);
      const at = n.body.match(/^Show the reward QR code at (.+) to redeem it\.$/);
      return {
        title: title ? t("n.unlocked.title", { reward: title }) : n.title,
        body: bonus ? t("n.unlocked.bonus", { n: bonus[1] }) : at ? t("n.unlocked.at", { venue: at[1] }) : t("n.unlocked.staff"),
      };
    }
    case "reward_redeemed": {
      const title = after(n.title, "Reward redeemed: ");
      const at = n.body.match(/Redeemed at (.+)\.$/);
      return {
        title: title ? t("n.redeemed.title", { reward: title }) : n.title,
        body: at ? t("n.redeemed.body", { venue: at[1] }) : n.body,
      };
    }
    case "reward_expiring": {
      const title = after(n.title, "Your reward expires soon: ");
      const before = n.body.match(/^Redeem it before (.+)\.$/);
      return {
        title: title ? t("n.expiring.title", { reward: title }) : n.title,
        body: before ? t("n.expiring.body", { date: before[1] }) : n.body,
      };
    }
    case "new_venue": {
      const name = after(n.title, "New venue: ");
      return { title: name ? t("n.venue.title", { venue: name }) : n.title, body: t("n.venue.body") };
    }
    case "referral_bonus": {
      const pts = n.body.match(/\+(\d+) points/);
      return { title: t("n.referral.title"), body: pts ? t("n.referral.body", { n: pts[1] }) : n.body };
    }
    case "portions_gift": {
      const m = n.title.match(/^Gift: (\d+) x (.+)$/);
      const from = n.body.match(/^(.+) shared \d+ portions with you\.$/);
      return {
        title: m ? t("n.gift.title", { n: m[1], product: m[2] }) : n.title,
        body: from ? t("n.gift.body", { name: from[1] }) : n.body,
      };
    }
    case "support_reply":
      return { title: t("n.support.reply"), body: n.body };
    case "support_new": {
      const who = after(n.title, "Support: ");
      return { title: t("n.support.new", { name: who ?? "" }), body: n.body };
    }
    case "level_up": {
      const level = after(n.title, "Level up: ");
      return { title: level ? t("n.level.title", { level }) : n.title, body: t("n.level.body") };
    }
    case "purchase": {
      const m = n.title.match(/^Purchase: (\d+) x (.+)$/);
      return { title: m ? t("n.purchase.title", { n: m[1], product: m[2] }) : n.title, body: t("n.purchase.body") };
    }
    case "credits_purchase": {
      const m = n.title.match(/\+(\d+)/);
      return { title: m ? t("n.creditsBought.title", { n: m[1] }) : n.title, body: t("n.creditsBought.body") };
    }
    case "portion_redeemed": {
      const product = after(n.title, "Portion redeemed: ");
      const m = n.body.match(/(-?\d+) portions left\. Redeemed at (.+?)\.(?: \+(\d+) points\.)?$/);
      const body = m ? t("n.portion.body", { n: m[1], venue: m[2] }) : n.body;
      return {
        title: product ? t("n.portion.title", { product }) : n.title,
        body: m?.[3] ? `${body} ${t("staff.pointsEarned", { n: m[3] })}.` : body,
      };
    }
    case "credits_spent": {
      const amount = n.title.match(/-(\d+)/);
      const m = n.body.match(/^(.*) at (.+)\. Balance: (\d+)\.$/);
      return {
        title: amount ? t("n.spent.title", { n: amount[1] }) : n.title,
        body: m ? t("n.spent.body", { item: m[1] === "Purchase" ? t("wallet.txSpent") : m[1], venue: m[2], n: m[3] }) : n.body,
      };
    }
    default:
      return raw; // new_campaign etc.: admin-written content
  }
}

export function translateLedger(t: I18n["t"], txType: string, description: string) {
  switch (txType) {
    case "checkin": {
      const portion = after(description, "Portion at ");
      if (portion) return t("ledger.portionAt", { venue: portion });
      const v = after(description, "Check-in at ");
      return v ? t("ledger.checkin", { venue: v }) : description;
    }
    case "new_venue_bonus": {
      const v = after(description, "First visit bonus: ");
      return v ? t("ledger.firstVisit", { venue: v }) : description;
    }
    case "referral":
      return description.startsWith("Welcome") ? t("ledger.referralWelcome") : t("ledger.referralFriend");
    case "reward_claim": {
      const ex = after(description, "Exchanged for 1 portion: ");
      if (ex) return t("ledger.exchanged", { product: ex });
      const r = after(description, "Unlocked: ");
      return r ? t("ledger.claim", { reward: r }) : description;
    }
    case "reward_bonus":
      return t("ledger.bonus", { reward: description });
    default:
      return description || t("ledger.adjustment");
  }
}

export function txTypeLabel(t: I18n["t"], txType: string) {
  const map: Record<string, Parameters<I18n["t"]>[0]> = {
    checkin: "tx.checkin", new_venue_bonus: "tx.new_venue_bonus", referral: "tx.referral", campaign: "tx.campaign",
    challenge: "tx.challenge", reward_claim: "tx.reward_claim", reward_bonus: "tx.reward_bonus", admin_adjustment: "tx.admin_adjustment",
  };
  return map[txType] ? t(map[txType]) : txType.replace(/_/g, " ");
}
