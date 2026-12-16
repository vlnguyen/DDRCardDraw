import { Checkbox } from "@blueprintjs/core";
import { eventSlice } from "../state/event.slice";
import { useAppDispatch, useAppState } from "../state/store";

/**
 * Toggles whether player names on draws must come from the players list.
 * Shown on both the Players tab and the event's global settings; both read
 * and write the same room-wide value.
 */
export function RequirePlayersFromListCheckbox() {
  const requirePlayersFromList = useAppState(
    (s) => s.event.players.requirePlayersFromList ?? false,
  );
  const dispatch = useAppDispatch();
  return (
    <Checkbox
      label="Require player names to come from the players list"
      checked={requirePlayersFromList}
      onChange={(e) =>
        dispatch(
          eventSlice.actions.setRequirePlayersFromList(e.currentTarget.checked),
        )
      }
    />
  );
}
