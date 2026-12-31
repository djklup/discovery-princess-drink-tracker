import assert from "node:assert/strict";
import test from "node:test";

import { createLeaderboardRecord } from "../src/leaderboard.js";

test("builds a public leaderboard row from aggregate counts only", () => {
  const record = createLeaderboardRecord(
    "00000000-0000-4000-8000-000000000001",
    "00000000-0000-4000-8000-000000000002",
    "  Deck Mate  ",
    {
      drinkCount: 12,
      differentDrinks: 8,
      differentVenues: 4,
    },
  );

  assert.deepEqual(record, {
    user_id: "00000000-0000-4000-8000-000000000001",
    device_id: "00000000-0000-4000-8000-000000000002",
    display_name: "Deck Mate",
    total_drinks: 12,
    unique_drinks: 8,
    unique_places: 4,
  });
});

test("rejects invalid names and inconsistent aggregate counts", () => {
  const summary = {
    drinkCount: 3,
    differentDrinks: 2,
    differentVenues: 1,
  };

  assert.throws(
    () =>
      createLeaderboardRecord(
        "00000000-0000-4000-8000-000000000001",
        "00000000-0000-4000-8000-000000000002",
        "No!",
        summary,
      ),
    TypeError,
  );
  assert.throws(
    () =>
      createLeaderboardRecord(
        "00000000-0000-4000-8000-000000000001",
        "00000000-0000-4000-8000-000000000002",
        "Deck Mate",
        {
        ...summary,
        differentDrinks: 4,
        },
      ),
    TypeError,
  );
});
