import {
  Alert,
  Button,
  Dialog,
  DialogBody,
  DialogFooter,
  FormGroup,
  Icon,
  InputGroup,
  Spinner,
} from "@blueprintjs/core";
import { useAtomValue } from "jotai";
import { nanoid } from "nanoid";
import { useEffect, useState } from "react";
import {
  fetchStartggEntrant,
  startggKeyAtom,
  StartggEntrant,
} from "../startgg-gql";
import { PlayerInfo, eventSlice } from "../state/event.slice";
import { useAppDispatch } from "../state/store";
import { displayPlayerName } from "./player-names";

/**
 * Modal for adding or editing one player. The id is shown but read-only: a new
 * player's is minted when the modal opens.
 */
export function PlayerEditDialog(props: {
  player: PlayerInfo | null;
  /** add `player` to the list rather than update the one with its id */
  isNew?: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog
      isOpen={!!props.player}
      onClose={props.onClose}
      title={props.isNew ? "Add player" : "Edit player"}
      style={{ width: "min(28rem, 92vw)" }}
    >
      {/* keyed so the form resets to each player's saved values */}
      {props.player && (
        <PlayerEditForm
          key={props.player.id}
          player={props.player}
          isNew={!!props.isNew}
          onClose={props.onClose}
        />
      )}
    </Dialog>
  );
}

/** a blank player for the add modal, with its id already minted */
export function newPlayer(): PlayerInfo {
  return { id: nanoid(8), gamerTag: "" };
}

function PlayerEditForm(props: {
  player: PlayerInfo;
  isNew: boolean;
  onClose: () => void;
}) {
  const { player, isNew } = props;
  const dispatch = useAppDispatch();
  const [gamerTag, setGamerTag] = useState(player.gamerTag);
  const [prefix, setPrefix] = useState(player.prefix ?? "");
  const [startggEntrantId, setStartggEntrantId] = useState(
    player.startggEntrantId ?? "",
  );
  const trimmedTag = gamerTag.trim();
  // a new player's blank tag isn't an error until someone has typed in it
  const [tagTouched, setTagTouched] = useState(!isNew);
  const showTagError = tagTouched && !trimmedTag;

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!trimmedTag) return;
    const trimmedPrefix = prefix.trim();
    const trimmedStartggId = startggEntrantId.trim();
    if (isNew) {
      // leave unset fields off entirely, as an import does
      dispatch(
        eventSlice.actions.addPlayer({
          id: player.id,
          gamerTag: trimmedTag,
          ...(trimmedPrefix ? { prefix: trimmedPrefix } : {}),
          ...(trimmedStartggId ? { startggEntrantId: trimmedStartggId } : {}),
        }),
      );
    } else {
      dispatch(
        eventSlice.actions.updatePlayer({
          id: player.id,
          gamerTag: trimmedTag,
          prefix: trimmedPrefix || undefined,
          startggEntrantId: trimmedStartggId || undefined,
        }),
      );
    }
    props.onClose();
  }

  return (
    <form onSubmit={handleSave}>
      <DialogBody>
        <FormGroup label="ID" labelFor="player-edit-id">
          <InputGroup id="player-edit-id" value={player.id} readOnly disabled />
        </FormGroup>
        <FormGroup
          label="start.gg ID"
          labelFor="player-edit-startgg"
          helperText="Used to match this player on a later start.gg import"
        >
          <InputGroup
            id="player-edit-startgg"
            value={startggEntrantId}
            onValueChange={setStartggEntrantId}
            autoFocus={isNew}
          />
          <StartggEntrantLookup
            entrantId={startggEntrantId.trim()}
            onApply={(entrant) => {
              setGamerTag(entrant.gamerTag);
              setTagTouched(true);
              setPrefix(entrant.prefix ?? "");
            }}
          />
        </FormGroup>
        <FormGroup
          label="Gamer tag"
          labelFor="player-edit-tag"
          intent={showTagError ? "danger" : "none"}
          helperText={showTagError ? "A gamer tag is required" : undefined}
        >
          <InputGroup
            id="player-edit-tag"
            value={gamerTag}
            onValueChange={(value) => {
              setGamerTag(value);
              setTagTouched(true);
            }}
            intent={showTagError ? "danger" : "none"}
            autoFocus={!isNew}
          />
        </FormGroup>
        <FormGroup label="Prefix" labelFor="player-edit-prefix">
          <InputGroup
            id="player-edit-prefix"
            value={prefix}
            onValueChange={setPrefix}
          />
        </FormGroup>
      </DialogBody>
      <DialogFooter
        actions={
          <>
            <Button text="Cancel" onClick={props.onClose} />
            <Button
              type="submit"
              text={isNew ? "Add" : "Save"}
              intent="primary"
              disabled={!trimmedTag}
            />
          </>
        }
      />
    </form>
  );
}

const LOOKUP_DEBOUNCE_MS = 1000;

type LookupState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "found"; entrant: StartggEntrant }
  | { status: "notFound"; entrantId: string }
  | { status: "error"; message: string };

/**
 * Says which start.gg entrant an id belongs to, looked up a second after the
 * id stops changing so typing doesn't fire a request per keystroke.
 */
function StartggEntrantLookup(props: {
  entrantId: string;
  /** fills the form's name fields from the entrant that was found */
  onApply: (entrant: StartggEntrant) => void;
}) {
  const { entrantId } = props;
  const apiKey = useAtomValue(startggKeyAtom);
  const [state, setState] = useState<LookupState>({ status: "idle" });

  useEffect(() => {
    if (!entrantId || !apiKey) {
      setState({ status: "idle" });
      return;
    }
    // start.gg ids are numeric, and the API errors on anything else
    if (!/^\d+$/.test(entrantId)) {
      setState({ status: "notFound", entrantId });
      return;
    }
    // a response for an id that has since been edited away is ignored
    let stale = false;
    setState({ status: "loading" });
    const timer = setTimeout(() => {
      fetchStartggEntrant(entrantId).then(
        (entrant) => {
          if (stale) return;
          setState(
            entrant
              ? { status: "found", entrant }
              : { status: "notFound", entrantId },
          );
        },
        (err: unknown) => {
          if (stale) return;
          setState({
            status: "error",
            message: err instanceof Error ? err.message : String(err),
          });
        },
      );
    }, LOOKUP_DEBOUNCE_MS);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [entrantId, apiKey]);

  if (!entrantId) return null;
  if (!apiKey) {
    return (
      <LookupLine icon="info-sign">
        Add a start.gg API key in the import dialog to look up this ID
      </LookupLine>
    );
  }
  switch (state.status) {
    case "idle":
      return null;
    case "loading":
      return (
        <LookupLine icon={<Spinner size={12} />}>Looking up player…</LookupLine>
      );
    case "found":
      return (
        <LookupLine
          icon="tick-circle"
          intent="success"
          action={
            <Button
              text="Apply"
              variant="minimal"
              size="small"
              intent="primary"
              title="Use this gamer tag and prefix"
              onClick={() => props.onApply(state.entrant)}
            />
          }
        >
          Found player: {displayPlayerName(state.entrant)}
        </LookupLine>
      );
    case "notFound":
      return (
        <LookupLine icon="warning-sign" intent="warning">
          No player found with ID {state.entrantId}
        </LookupLine>
      );
    case "error":
      return (
        <LookupLine icon="error" intent="danger">
          Couldn't look up this ID: {state.message}
        </LookupLine>
      );
  }
}

function LookupLine(props: {
  icon: React.ComponentProps<typeof Icon>["icon"] | React.ReactElement;
  intent?: "success" | "warning" | "danger";
  /** a control after the text, kept on the same centre line as it */
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div
      role="status"
      style={{
        display: "flex",
        alignItems: "center",
        gap: "0.4em",
        marginTop: "0.4em",
      }}
    >
      {typeof props.icon === "string" ? (
        <Icon icon={props.icon} intent={props.intent} size={12} />
      ) : (
        props.icon
      )}
      <span>{props.children}</span>
      {props.action}
    </div>
  );
}

/** Confirmation before removing a player from the players list. */
export function PlayerDeleteAlert(props: {
  player: PlayerInfo | null;
  onClose: () => void;
}) {
  const dispatch = useAppDispatch();
  const { player } = props;
  return (
    <Alert
      isOpen={!!player}
      intent="danger"
      icon="trash"
      confirmButtonText="Delete"
      cancelButtonText="Cancel"
      canEscapeKeyCancel
      canOutsideClickCancel
      onCancel={props.onClose}
      onConfirm={() => {
        if (player) dispatch(eventSlice.actions.removePlayer(player.id));
        props.onClose();
      }}
    >
      {player && (
        <p>
          Delete <strong>{displayPlayerName(player)}</strong> from the players
          list? This can't be undone.
        </p>
      )}
    </Alert>
  );
}
