import { beforeEach, describe, expect, it } from "vitest";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { campaignsCol } from "@/server/campaigns/repo";
import { emptyStats } from "@/lib/delivery";
import {
  adminRequest,
  clearEmulatorFirestore,
  resetServerModuleCaches,
  seedSendReadySettings,
  sessionHeadersForAdmin,
} from "./helpers";

describe("campaign recipients export", () => {
  const actor = "export.actor@example.com";
  let GET: typeof import("@/app/api/campaigns/[id]/recipients/export/route").GET;

  beforeEach(async () => {
    resetServerModuleCaches();
    await clearEmulatorFirestore();
    await seedSendReadySettings(actor);
    const mod = await import("@/app/api/campaigns/[id]/recipients/export/route");
    GET = mod.GET;
  });

  async function seedCampaign() {
    const ref = campaignsCol().doc();
    await ref.set({
      updateId: "upd-1",
      updateVersion: 1,
      title: "Export Test Update",
      subject: "Hello investors",
      previewText: "",
      sender: { fromName: "IR", fromEmail: "ir@example.com", replyTo: "ir@example.com" },
      audience: { groupIds: [], groupNames: [], allActive: true },
      pdfDelivery: "none",
      snapshotHash: "hash",
      status: "sent",
      approved: true,
      approvedAt: Timestamp.now(),
      stats: { ...emptyStats(), accepted: 2, delivered: 1, bounced: 1 },
      createdBy: actor,
      createdAt: FieldValue.serverTimestamp(),
      approval: { approvedBy: actor, approvedAt: Timestamp.now() },
    });
    const deliveredAt = Timestamp.fromDate(new Date("2026-01-02T12:00:00Z"));
    const bouncedAt = Timestamp.fromDate(new Date("2026-01-02T12:05:00Z"));
    await ref.collection("recipients").doc("r-delivered").set({
      investorId: "r-delivered",
      email: "delivered@example.com",
      firstName: "Dee",
      lastName: "Livered",
      organization: "Good Fund",
      sortKey: "livered\u0000dee\u0000r-delivered",
      status: "delivered",
      attempts: 1,
      providerMessageId: "msg-1",
      lastError: null,
      queuedAt: Timestamp.fromDate(new Date("2026-01-02T11:00:00Z")),
      acceptedAt: Timestamp.fromDate(new Date("2026-01-02T11:01:00Z")),
      deliveredAt,
      openedAt: Timestamp.fromDate(new Date("2026-01-02T13:00:00Z")),
    });
    await ref.collection("recipients").doc("r-bounced").set({
      investorId: "r-bounced",
      email: "bounced@example.com",
      firstName: "Bo",
      lastName: "Unced",
      organization: "Bad List",
      sortKey: "unced\u0000bo\u0000r-bounced",
      status: "bounced",
      attempts: 1,
      providerMessageId: "msg-2",
      lastError: "550 mailbox unavailable",
      queuedAt: Timestamp.fromDate(new Date("2026-01-02T11:00:00Z")),
      acceptedAt: Timestamp.fromDate(new Date("2026-01-02T11:01:00Z")),
      bouncedAt,
    });
    return ref.id;
  }

  it("requires auth", async () => {
    const id = await seedCampaign();
    const res = await GET(adminRequest("GET", `/api/campaigns/${id}/recipients/export`), {
      params: Promise.resolve({ id }),
    });
    expect(res.status).toBe(401);
  });

  it("streams CSV for all recipients and filters by status", async () => {
    const id = await seedCampaign();
    const headers = await sessionHeadersForAdmin(actor);

    const all = await GET(adminRequest("GET", `/api/campaigns/${id}/recipients/export`, { headers }), {
      params: Promise.resolve({ id }),
    });
    expect(all.status).toBe(200);
    expect(all.headers.get("content-type")).toMatch(/text\/csv/);
    const csv = await all.text();
    expect(csv).toContain("First name,Last name,Email");
    expect(csv).toContain("delivered@example.com");
    expect(csv).toContain("bounced@example.com");
    expect(csv).toContain("550 mailbox unavailable");

    const filtered = await GET(
      adminRequest("GET", `/api/campaigns/${id}/recipients/export?status=delivered`, { headers }),
      { params: Promise.resolve({ id }) },
    );
    expect(filtered.status).toBe(200);
    const deliveredCsv = await filtered.text();
    expect(deliveredCsv).toContain("delivered@example.com");
    expect(deliveredCsv).not.toContain("bounced@example.com");
    expect(filtered.headers.get("content-disposition")).toMatch(/delivered/);
  });

  it("filters export by engagement=opened", async () => {
    const id = await seedCampaign();
    const headers = await sessionHeadersForAdmin(actor);
    const res = await GET(
      adminRequest("GET", `/api/campaigns/${id}/recipients/export?engagement=opened`, { headers }),
      { params: Promise.resolve({ id }) },
    );
    expect(res.status).toBe(200);
    const csv = await res.text();
    expect(csv).toContain("delivered@example.com");
    expect(csv).not.toContain("bounced@example.com");
  });
});
