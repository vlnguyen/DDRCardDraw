import {
  Alert,
  Classes,
  Button,
  Dialog,
  DialogBody,
  DialogFooter,
  FormGroup,
  HTMLTable,
  InputGroup,
  NonIdealState,
} from "@blueprintjs/core";
import classNames from "classnames";
import { useState } from "react";
import { List } from "react-movable";
import { DragHandle } from "../common-components/drag-handle";
import styles from "./controls.css";
import { eventSlice, sameRoundName } from "../state/event.slice";
import { useAppDispatch, useAppState } from "../state/store";
import { RequireRoundsFromListCheckbox } from "./require-rounds-checkbox";

/** null when nothing is open, "" for a new round, else the round being edited */
type EditTarget = string | null;

/** The Rounds settings tab: the event's list of round names for draw titles. */
export function RoundsTab() {
  const [editing, setEditing] = useState<EditTarget>(null);
  return (
    <div style={{ maxWidth: "30em" }}>
      <RequireRoundsFromListCheckbox />
      <Button icon="add" text="Add round" onClick={() => setEditing("")} />
      <div style={{ paddingTop: "1.5em" }}>
        <RoundsTable onEdit={setEditing} />
      </div>
      <RoundEditDialog
        round={editing}
        isNew={editing === ""}
        onClose={() => setEditing(null)}
      />
    </div>
  );
}

function RoundsTable(props: { onEdit: (round: string) => void }) {
  const rounds = useAppState((s) => s.event.rounds.rounds) ?? [];
  const [deleting, setDeleting] = useState<string | null>(null);
  const dispatch = useAppDispatch();
  if (!rounds.length) {
    return (
      <NonIdealState
        title="No rounds yet"
        description="Add the rounds your event runs, like Pools or Grand Finals."
      />
    );
  }
  return (
    <>
      <h4>
        {rounds.length} round{rounds.length === 1 ? "" : "s"}
      </h4>
      <List
        lockVertically
        values={rounds}
        onChange={({ oldIndex, newIndex }) =>
          dispatch(
            eventSlice.actions.moveRound({
              name: rounds[oldIndex],
              toIndex: newIndex,
            }),
          )
        }
        renderList={({ children, props: listProps }) => (
          <HTMLTable compact striped style={{ width: "100%" }}>
            <thead>
              <tr>
                <th />
                <th />
                <th>Name</th>
                <th />
              </tr>
            </thead>
            <tbody {...listProps}>{children}</tbody>
          </HTMLTable>
        )}
        renderItem={({ value: round, props: itemProps, isDragged }) => {
          const { key, ...rest } = itemProps;
          // the drag ghost moves whichever element holds these props, so while
          // dragging they go on its wrapper table rather than the row
          const row = (
            <tr key={isDragged ? undefined : key} {...(isDragged ? {} : rest)}>
              <td style={{ width: 1, verticalAlign: "middle" }}>
                <DragHandle isDragged={isDragged} />
              </td>
              <td style={{ width: 1 }}>
                <Button
                  icon="edit"
                  variant="minimal"
                  size="small"
                  aria-label={`Edit ${round}`}
                  title="Edit"
                  onClick={() => props.onEdit(round)}
                />
              </td>
              <td>{round}</td>
              <td style={{ width: 1 }}>
                <Button
                  icon="trash"
                  variant="minimal"
                  size="small"
                  intent="danger"
                  aria-label={`Delete ${round}`}
                  title="Delete"
                  onClick={() => setDeleting(round)}
                />
              </td>
            </tr>
          );
          // the row being dragged is drawn outside the table, so it needs a
          // table of its own to keep its cells laid out as rows
          return isDragged ? (
            <table
              key={key}
              {...rest}
              className={classNames(
                Classes.HTML_TABLE,
                Classes.COMPACT,
                styles.draggedRow,
              )}
            >
              <tbody>{row}</tbody>
            </table>
          ) : (
            row
          );
        }}
      />
      <RoundDeleteAlert round={deleting} onClose={() => setDeleting(null)} />
    </>
  );
}

/** Modal for adding a round or renaming one. */
function RoundEditDialog(props: {
  round: EditTarget;
  isNew: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog
      isOpen={props.round !== null}
      onClose={props.onClose}
      title={props.isNew ? "Add round" : "Edit round"}
      style={{ width: "min(28rem, 92vw)" }}
    >
      {/* keyed so the form resets to each round's saved name */}
      {props.round !== null && (
        <RoundEditForm
          key={props.round}
          round={props.round}
          isNew={props.isNew}
          onClose={props.onClose}
        />
      )}
    </Dialog>
  );
}

function RoundEditForm(props: {
  round: string;
  isNew: boolean;
  onClose: () => void;
}) {
  const { round, isNew } = props;
  const dispatch = useAppDispatch();
  const rounds = useAppState((s) => s.event.rounds.rounds) ?? [];
  const [name, setName] = useState(round);
  // a new round's blank name isn't an error until someone has typed in it
  const [touched, setTouched] = useState(!isNew);
  const trimmed = name.trim();
  const duplicate = rounds.some(
    (r) => (isNew || r !== round) && sameRoundName(r, trimmed),
  );
  const error = !trimmed
    ? touched && "A name is required"
    : duplicate && "A round with this name already exists";

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!trimmed || duplicate) return;
    if (isNew) {
      dispatch(eventSlice.actions.addRound(trimmed));
    } else if (trimmed !== round) {
      dispatch(eventSlice.actions.renameRound({ from: round, to: trimmed }));
    }
    props.onClose();
  }

  return (
    <form onSubmit={handleSave}>
      <DialogBody>
        <FormGroup
          label="Name"
          labelFor="round-edit-name"
          intent={error ? "danger" : "none"}
          helperText={
            error ||
            (!isNew && "Draws already titled with the old name keep it")
          }
        >
          <InputGroup
            id="round-edit-name"
            value={name}
            onValueChange={(value) => {
              setName(value);
              setTouched(true);
            }}
            intent={error ? "danger" : "none"}
            autoFocus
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
              disabled={!trimmed || duplicate}
            />
          </>
        }
      />
    </form>
  );
}

/** Confirmation before removing a round from the rounds list. */
function RoundDeleteAlert(props: {
  round: string | null;
  onClose: () => void;
}) {
  const dispatch = useAppDispatch();
  const { round } = props;
  return (
    <Alert
      isOpen={round !== null}
      intent="danger"
      icon="trash"
      confirmButtonText="Delete"
      cancelButtonText="Cancel"
      canEscapeKeyCancel
      canOutsideClickCancel
      onCancel={props.onClose}
      onConfirm={() => {
        if (round !== null) dispatch(eventSlice.actions.removeRound(round));
        props.onClose();
      }}
    >
      {round !== null && (
        <p>
          Delete <strong>{round}</strong> from the rounds list? This can't be
          undone.
        </p>
      )}
    </Alert>
  );
}
