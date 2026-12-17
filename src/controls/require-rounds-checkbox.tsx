import { Checkbox } from "@blueprintjs/core";
import { eventSlice } from "../state/event.slice";
import { useAppDispatch, useAppState } from "../state/store";

/**
 * Toggles whether a new draw's title must come from the rounds list. Shown on
 * both the Rounds tab and the event's global settings; both read and write the
 * same room-wide value.
 */
export function RequireRoundsFromListCheckbox() {
  const requireRoundsFromList = useAppState(
    (s) => s.event.rounds.requireRoundsFromList ?? false,
  );
  const dispatch = useAppDispatch();
  return (
    <Checkbox
      label="Require draw titles to come from the rounds list"
      checked={requireRoundsFromList}
      onChange={(e) =>
        dispatch(
          eventSlice.actions.setRequireRoundsFromList(e.currentTarget.checked),
        )
      }
    />
  );
}
