import json
from urllib.request import urlopen


API = "https://api.deadlock-api.com/v1"
SOURCES = {
    1: "Hero kills",
    2: "Lane troopers",
    3: "Jungle",
    4: "Bosses and objectives",
    5: "Rift and Urn",
    6: "Kill assists",
    7: "Denies",
    8: "Team catch-up",
    9: "Assassinate",
    10: "Trophy Collector",
    11: "Sinner's Sacrifice",
    12: "Boxes and breakables",
    13: "Golden Goose Egg",
}


def read_json(path):
    with urlopen(API + path, timeout=20) as response:
        return json.load(response)


def player_windows(stats):
    windows = []
    previous_sources = {}
    previous_time = 0
    previous_worth = None
    previous_losses = 0

    for sample in sorted(stats, key=lambda row: row["time_stamp_s"] or 0):
        sources = sample.get("gold_sources")
        if not sources:
            continue

        time = sample["time_stamp_s"] or 0
        totals = {
            row["source"]: (row.get("gold") or 0) + (row.get("gold_orbs") or 0)
            for row in sources
        }
        worth = sample.get("net_worth")
        losses = sample.get("gold_death_loss")

        if time > previous_time:
            rows = []
            for source, total in totals.items():
                amount = total - previous_sources.get(source, 0)
                if amount:
                    rows.append([SOURCES.get(source, f"Source {source}"), amount])
            rows.sort(key=lambda row: -row[1])

            if losses is not None and previous_losses is not None and losses > previous_losses:
                rows.append(["Lost on death", previous_losses - losses])

            recorded = sum(amount for _, amount in rows)
            net_change = None if worth is None or previous_worth is None else worth - previous_worth
            if net_change is not None and net_change != recorded:
                rows.append(["Unattributed change", net_change - recorded])

            windows.append({
                "start": previous_time,
                "end": time,
                "rows": rows,
                "netChange": net_change,
                "recordedChange": recorded,
            })

        previous_time = time
        previous_sources = totals
        previous_worth = worth
        previous_losses = losses

    return windows


def load_replay_breakdown(match_id):
    match = read_json(f"/matches/{match_id}/metadata")["match_info"]
    if str(match["match_id"]) != str(match_id):
        raise ValueError("The API returned a different match ID.")

    hero_names = {hero["id"]: hero["name"] for hero in read_json("/assets/heroes")}
    heroes = {
        hero_names[player["hero_id"]].lower(): player_windows(player.get("stats") or [])
        for player in match["players"]
    }
    if len(heroes) != len(match["players"]) or not heroes or not all(heroes.values()):
        raise ValueError("This replay needs distinct heroes with recorded soul sources for each player.")

    return {"matchId": str(match_id), "heroes": heroes}
