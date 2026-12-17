import { Button, MenuItem } from "@blueprintjs/core";
import { CaretDown } from "@blueprintjs/icons";
import { ItemPredicate, ItemRenderer, Select } from "@blueprintjs/select";

const matchesQuery: ItemPredicate<string> = (query, round) =>
  round.toLowerCase().includes(query.trim().toLowerCase());

/** Picks one round name from the event's rounds list, in list order. */
export function RoundSelect(props: {
  rounds: string[];
  /** the picked round's name, or anything else when none is picked */
  value: string;
  onSelect: (round: string) => void;
}) {
  const { rounds, value } = props;
  const selected = rounds.includes(value) ? value : undefined;

  const renderItem: ItemRenderer<string> = (
    round,
    { handleClick, handleFocus, modifiers, ref },
  ) =>
    modifiers.matchesPredicate ? (
      <MenuItem
        key={round}
        ref={ref}
        roleStructure="listoption"
        text={round}
        active={modifiers.active}
        selected={round === selected}
        onClick={handleClick}
        onFocus={handleFocus}
      />
    ) : null;

  return (
    <Select<string>
      fill
      items={rounds}
      itemPredicate={matchesQuery}
      itemRenderer={renderItem}
      onItemSelect={props.onSelect}
      noResults={<MenuItem disabled text="No matching rounds" />}
      inputProps={{ placeholder: "Search rounds…" }}
      popoverProps={{ minimal: true, matchTargetWidth: true }}
      resetOnClose
    >
      <Button
        fill
        alignText="start"
        endIcon={<CaretDown />}
        text={selected ?? "Choose a round…"}
        // stands out until it's filled in
        intent={selected ? "none" : "warning"}
        variant={selected ? "solid" : "outlined"}
      />
    </Select>
  );
}
