import { ErrorBoundary } from "react-error-boundary";
import { ErrorFallback } from "../utils/error-fallback";
import ControlsDrawer from "./controls-drawer";
import React, { useEffect, useMemo, useState } from "react";
import { FormattedMessage } from "react-intl";
import { Link, useNavigate, useParams } from "react-router-dom";
import { CircleArrowLeft } from "@blueprintjs/icons";
import {
  Button,
  Checkbox,
  FormGroup,
  HTMLTable,
  InputGroup,
  NonIdealState,
  Tab,
  Tabs,
} from "@blueprintjs/core";
import { useAppDispatch, useAppState } from "../state/store";
import {
  configSlice,
  ConfigState,
  isConfigHidden,
} from "../state/config.slice";
import { eventSlice } from "../state/event.slice";
import { GameDataSelect } from "../version-select";
import { useLastConfigSelected } from "../state/config.atoms";
import { changeGameKeyForConfig } from "../state/thunks";
import { ConfigList, GLOBAL_SETTINGS_ID } from "./config-select";
import { EventSettings } from "./event-settings";
import { LocalSettings } from "./local-settings";
import { StartggImportDialog } from "./startgg-import-dialog";
import { sortByGamerTag } from "./player-names";

export function ConfigPage() {
  const navigate = useNavigate();
  // The selected config lives in the path (config/:configId) so it's linkable and
  // survives remounts. All navigation is route-relative: ".." pops the whole
  // config/:configId route back to its parent (classic or /e/:roomName), so the same
  // code works in both modes without knowing which one we're in.
  const { configId: paramConfigId } = useParams<"configId">();
  const configId = paramConfigId || null;

  const lastSelected = useLastConfigSelected() || null;
  const lastSelectedExists = useAppState((s) =>
    lastSelected ? !!configSlice.selectors.selectById(s, lastSelected) : false,
  );
  // On the bare /config route, redirect to the most recently selected config if one
  // still exists, so what's shown always matches the URL.
  useEffect(() => {
    if (!paramConfigId && lastSelected && lastSelectedExists) {
      navigate(`../config/${lastSelected}`, { replace: true });
    }
  }, [paramConfigId, lastSelected, lastSelectedExists, navigate]);

  function setNextConfig(id: string | null) {
    navigate(id ? `../config/${id}` : "../config", { replace: true });
  }

  return (
    <div style={{ paddingInline: "1em" }}>
      <h1>
        <Link to="..">
          <CircleArrowLeft size={20} style={{ verticalAlign: "middle" }} />
        </Link>{" "}
        <FormattedMessage id="controls.drawerTitle" />
      </h1>
      <Tabs id="settings-tabs" defaultSelectedTabId="draw-configs" large>
        <Tab
          id="draw-configs"
          title="Draw Configs"
          panel={
            <div style={{ display: "grid", gridTemplateColumns: "1fr 5fr" }}>
              <div>
                <ConfigList selectedId={configId} onChange={setNextConfig} />
              </div>
              {configId === GLOBAL_SETTINGS_ID ? (
                <div style={{ maxWidth: "30em" }}>
                  <ErrorBoundary fallback={<ErrorFallback />}>
                    <EventSettings />
                    <LocalSettings />
                  </ErrorBoundary>
                </div>
              ) : (
                <ConfigIdGate configId={configId}>
                  <div style={{ maxWidth: "30em" }}>
                    <ConfigCoreFields configId={configId} />
                    <ErrorBoundary fallback={<ErrorFallback />}>
                      <ControlsDrawer configId={configId} />
                    </ErrorBoundary>
                  </div>
                </ConfigIdGate>
              )}
            </div>
          }
        />
        <Tab id="players" title="Players" panel={<PlayersTab />} />
      </Tabs>
    </div>
  );
}

function PlayersTab() {
  const requirePlayersFromList = useAppState(
    (s) => s.event.players.requirePlayersFromList ?? false,
  );
  const dispatch = useAppDispatch();
  const [startggImportOpen, setStartggImportOpen] = useState(false);
  return (
    <div style={{ maxWidth: "30em" }}>
      <Checkbox
        label="Require player names to come from the players list"
        checked={requirePlayersFromList}
        onChange={(e) =>
          dispatch(
            eventSlice.actions.setRequirePlayersFromList(
              e.currentTarget.checked,
            ),
          )
        }
      />
      <Button
        text="Import from start.gg"
        onClick={() => setStartggImportOpen(true)}
      />
      <StartggImportDialog
        isOpen={startggImportOpen}
        onClose={() => setStartggImportOpen(false)}
      />
      <div style={{ paddingTop: "1.5em" }}>
        <PlayersTable />
      </div>
    </div>
  );
}

function PlayersTable() {
  const players = useAppState((s) => s.event.players.players);
  const sorted = useMemo(() => sortByGamerTag(players ?? []), [players]);
  if (!sorted.length) {
    return (
      <NonIdealState
        title="No players yet"
        description="Import players from start.gg to fill the players list."
      />
    );
  }
  return (
    <>
      <h4>
        {sorted.length} player{sorted.length === 1 ? "" : "s"}
      </h4>
      <HTMLTable compact striped style={{ width: "100%" }}>
        <thead>
          <tr>
            <th>Gamer tag</th>
            <th>Prefix</th>
            <th>ID</th>
            <th>start.gg ID</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((p) => (
            <tr key={p.id}>
              <td>{p.gamerTag}</td>
              <td>{p.prefix}</td>
              <td>
                <code>{p.id}</code>
              </td>
              <td>{p.startggEntrantId}</td>
            </tr>
          ))}
        </tbody>
      </HTMLTable>
    </>
  );
}

function ConfigIdGate({
  configId,
  children,
}: {
  configId: string | null;
  children: React.ReactNode;
}) {
  const configExists = useAppState((s) =>
    configId ? !!configSlice.selectors.selectById(s, configId) : false,
  );
  if (configExists) {
    return children;
  }
  return null;
}

function ConfigCoreFields({ configId }: { configId: string | null }) {
  const name = useAppState(
    (s) => configId && s.config.entities[configId]?.name,
  );
  const gameKey = useAppState(
    (s) => configId && s.config.entities[configId]?.gameKey,
  );
  const hidden = useAppState((s) => {
    const config = configId && s.config.entities[configId];
    return !!config && isConfigHidden(config);
  });
  const dispatch = useAppDispatch();
  if (!configId) return null;
  const updateConfig = (changes: Partial<ConfigState>) => {
    dispatch(
      configSlice.actions.updateOne({
        id: configId,
        changes,
      }),
    );
  };
  return (
    <div style={{ paddingInline: "1.5em" }}>
      <FormGroup label="Name">
        <InputGroup
          value={name || ""}
          onChange={(e) => updateConfig({ name: e.currentTarget.value })}
        />
      </FormGroup>
      <FormGroup>
        <Checkbox
          label="Hide in config selector when creating draws"
          checked={hidden}
          onChange={(e) =>
            updateConfig({
              visibility: e.currentTarget.checked ? "hide" : "show",
            })
          }
        />
      </FormGroup>
      <FormGroup label="Game Data">
        <GameDataSelect
          fill
          value={gameKey || undefined}
          onGameSelect={(newGame) =>
            dispatch(changeGameKeyForConfig(configId, newGame))
          }
        />
      </FormGroup>
    </div>
  );
}
