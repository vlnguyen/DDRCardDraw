import {
  Button,
  Callout,
  Dialog,
  DialogBody,
  DialogFooter,
  HTMLTable,
  NonIdealState,
  Spinner,
} from "@blueprintjs/core";
import { useAtomValue } from "jotai";
import { useCallback, useEffect, useState } from "react";
import {
  fetchAllEventEntrants,
  startggEventSlug,
  startggKeyAtom,
  StartggEntrant,
} from "../startgg-gql";
import { StartggCredsManager } from "../startgg-gql/components";
import { useAppDispatch } from "../state/store";
import { eventSlice } from "../state/event.slice";
import { toaster } from "../toaster";
import { displayPlayerName, sortByGamerTag } from "./player-names";

/** Wizard for importing the players list from a start.gg event. */
export function StartggImportDialog(props: {
  isOpen: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog
      isOpen={props.isOpen}
      onClose={props.onClose}
      title="Import from start.gg"
      style={{ width: "min(46rem, 92vw)" }}
    >
      {/* only mounted while open, so nothing is fetched while closed */}
      <StartggImportWizard onClose={props.onClose} />
    </Dialog>
  );
}

function StartggImportWizard(props: { onClose: () => void }) {
  // bumped on every save so re-saving unchanged credentials still refreshes
  const [refreshNonce, setRefreshNonce] = useState(0);
  const handleSave = useCallback(() => setRefreshNonce((n) => n + 1), []);
  const entrantsState = useStartggEntrants(refreshNonce);
  const dispatch = useAppDispatch();

  function handleImport() {
    if (entrantsState.status !== "loaded") return;
    const { entrants } = entrantsState;
    dispatch(eventSlice.actions.importStartggPlayers(entrants));
    toaster.show({
      intent: "success",
      message: `Imported ${entrants.length} player${entrants.length === 1 ? "" : "s"} from start.gg`,
    });
    props.onClose();
  }

  return (
    <>
      <DialogBody>
        <StartggCredsManager hideEventPicker onSave={handleSave} />
        <StartggPlayersPreview state={entrantsState} />
      </DialogBody>
      <DialogFooter
        actions={
          <>
            <Button text="Cancel" onClick={props.onClose} />
            <Button
              text="Import"
              intent="primary"
              disabled={entrantsState.status !== "loaded"}
              onClick={handleImport}
            />
          </>
        }
      />
    </>
  );
}

type EntrantsState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "loaded"; entrants: StartggEntrant[] };

function useStartggEntrants(refreshNonce: number) {
  const apiKey = useAtomValue(startggKeyAtom);
  const eventSlug = useAtomValue(startggEventSlug);
  const [state, setState] = useState<EntrantsState>({ status: "idle" });

  useEffect(() => {
    if (!apiKey || !eventSlug) {
      setState({ status: "idle" });
      return;
    }
    let cancelled = false;
    setState({ status: "loading" });
    fetchAllEventEntrants(eventSlug).then(
      (entrants) => {
        if (!cancelled) {
          setState({ status: "loaded", entrants: sortByGamerTag(entrants) });
        }
      },
      (e: unknown) => {
        if (!cancelled) {
          setState({
            status: "error",
            message: e instanceof Error ? e.message : String(e),
          });
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [apiKey, eventSlug, refreshNonce]);

  return state;
}

function StartggPlayersPreview(props: { state: EntrantsState }) {
  const { state } = props;
  switch (state.status) {
    case "idle":
      return (
        <NonIdealState description="Save an api key and event slug to load players." />
      );
    case "loading":
      return (
        <NonIdealState icon={<Spinner />} description="Loading players…" />
      );
    case "error":
      return (
        <Callout intent="danger" title="Couldn't load players">
          {state.message}
        </Callout>
      );
    case "loaded":
      return (
        <>
          <h4>
            {state.entrants.length} player
            {state.entrants.length === 1 ? "" : "s"}
          </h4>
          <div style={{ maxHeight: "20em", overflowY: "auto" }}>
            <HTMLTable compact striped style={{ width: "100%" }}>
              <tbody>
                {state.entrants.map((e) => (
                  <tr key={e.id}>
                    <td>{displayPlayerName(e)}</td>
                  </tr>
                ))}
              </tbody>
            </HTMLTable>
          </div>
        </>
      );
  }
}
