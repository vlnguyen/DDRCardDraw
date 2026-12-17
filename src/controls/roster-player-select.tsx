import { Button, MenuItem } from "@blueprintjs/core";
import { CaretDown } from "@blueprintjs/icons";
import { ItemPredicate, ItemRenderer, Select } from "@blueprintjs/select";
import { useMemo } from "react";
import { PlayerInfo } from "../state/event.slice";
import { displayPlayerName, sortByGamerTag } from "./player-names";

const matchesQuery: ItemPredicate<PlayerInfo> = (query, player) => {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return (
    player.gamerTag.toLowerCase().includes(q) ||
    !!player.prefix?.toLowerCase().includes(q)
  );
};

/**
 * Picks one player from the event's players list. Players already picked
 * elsewhere in the same draw are listed but can't be chosen again.
 */
export function RosterPlayerSelect(props: {
  roster: PlayerInfo[];
  /** the picked player's id, or anything else when nobody is picked */
  selectedId: string;
  /** ids picked in the draw's other rows */
  takenIds: ReadonlySet<string>;
  onSelect: (player: PlayerInfo) => void;
}) {
  const { roster, selectedId, takenIds } = props;
  const items = useMemo(() => sortByGamerTag(roster), [roster]);
  const selected = roster.find((p) => p.id === selectedId);

  const renderItem: ItemRenderer<PlayerInfo> = (
    player,
    { handleClick, handleFocus, modifiers, ref },
  ) => {
    if (!modifiers.matchesPredicate) return null;
    const taken = takenIds.has(player.id);
    return (
      <MenuItem
        key={player.id}
        ref={ref}
        roleStructure="listoption"
        text={displayPlayerName(player)}
        active={modifiers.active}
        selected={player.id === selectedId}
        disabled={taken}
        title={taken ? "Already in this draw" : undefined}
        onClick={handleClick}
        onFocus={handleFocus}
      />
    );
  };

  return (
    <Select<PlayerInfo>
      fill
      items={items}
      itemPredicate={matchesQuery}
      itemRenderer={renderItem}
      itemDisabled={(player) => takenIds.has(player.id)}
      onItemSelect={props.onSelect}
      noResults={<MenuItem disabled text="No matching players" />}
      inputProps={{ placeholder: "Search players…" }}
      popoverProps={{ minimal: true, matchTargetWidth: true }}
      resetOnClose
    >
      <Button
        fill
        alignText="start"
        endIcon={<CaretDown />}
        text={selected ? displayPlayerName(selected) : "Choose a player…"}
        // an empty row stands out until it's filled in
        intent={selected ? "none" : "warning"}
        variant={selected ? "solid" : "outlined"}
      />
    </Select>
  );
}
