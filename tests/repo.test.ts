import "fake-indexeddb/auto"
import { describe, expect, it } from "vitest"
import { confirmMemorized, listItems, listBookmarks, recordRevision, startItem, toggleBookmark, listRevisions, takeTombstones } from "../src/services/offline/repo"

describe("local repository", () => {
  it("does not mark a passage memorized until confirmed", async () => {
    const item = await startItem(1, 1, 7)
    expect(item.confirmed_at).toBeNull()
    await recordRevision(item.id, 2, "self")
    expect((await listRevisions()).length).toBe(0) // ignored: not confirmed
    const done = await confirmMemorized(item.id)
    expect(done?.confirmed_at).toBeTruthy()
    expect(done?.due_at).toBeTruthy()
    await recordRevision(item.id, 3, "exam")
    expect((await listRevisions()).length).toBe(1)
    expect((await listItems()).length).toBe(1)
  })
  it("toggles bookmarks and records tombstones for sync", async () => {
    expect(await toggleBookmark({ surah: 2, ayah: 5, page: 3 })).toBe(true)
    expect((await listBookmarks()).length).toBe(1)
    expect(await toggleBookmark({ surah: 2, ayah: 5, page: 3 })).toBe(false)
    expect((await listBookmarks()).length).toBe(0)
    expect((await takeTombstones()).some((t) => t.table === "user_bookmarks")).toBe(true)
  })
})
