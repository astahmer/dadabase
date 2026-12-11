import { describe, expect, it } from "vitest";

import {
  type ChatContextAttachment,
  chatContextAttachmentKey,
  dataClassesForChatContext,
  sanitizeChatContextAttachments,
  serializeChatContextAttachments,
} from "./chat-context.ts";
import { DEFAULT_CHAT_DATA_ACCESS } from "./chat-data-access.ts";

describe("chat context attachments", () => {
  it("keeps selection metadata but excludes row values when sample-row access is disabled", () => {
    const selection = {
      kind: "selection",
      schema: "public",
      table: "users",
      columns: ["id", "email"],
      rowIds: ["1"],
    } satisfies ChatContextAttachment;
    const selectedRows = { ...selection, rows: [{ id: 1, email: "user@example.com" }] };

    expect(
      sanitizeChatContextAttachments([selectedRows], {
        ...DEFAULT_CHAT_DATA_ACCESS,
        sampleRows: false,
      }),
    ).toEqual([selection]);
    expect(
      sanitizeChatContextAttachments([selectedRows], {
        ...DEFAULT_CHAT_DATA_ACCESS,
        sampleRows: true,
      }),
    ).toEqual([selectedRows]);
  });

  it("keeps result rows only with query-result access and serializes deterministically", () => {
    const attachments = sanitizeChatContextAttachments(
      [{ kind: "result", columns: ["count"], rowCount: 1, rows: [{ count: 3 }] }],
      { ...DEFAULT_CHAT_DATA_ACCESS, queryResults: true },
    );

    expect(attachments[0]).toEqual({
      kind: "result",
      columns: ["count"],
      rowCount: 1,
      rows: [{ count: 3 }],
    });
    expect(dataClassesForChatContext(attachments)).toEqual(["query-results"]);
    expect(serializeChatContextAttachments(attachments)).toContain('"count":3');
  });

  it("uses the same removal key before and after sanitization", () => {
    const raw = { kind: "table" as const, schema: "main", table: "users" };
    const sanitized = sanitizeChatContextAttachments([raw], DEFAULT_CHAT_DATA_ACCESS)[0];

    expect(sanitized).toBeDefined();
    expect(chatContextAttachmentKey(raw)).toBe(chatContextAttachmentKey(sanitized!));
  });
});
