import { PayloadAction, createSelector, createSlice } from "@reduxjs/toolkit";
import { nanoid } from "nanoid";
import { CompoundSetId } from "../models/Drawing";
import { DEFAULT_PAYOUT_SCHEME } from "../models/payout-scheme";
import { mergeDraws } from "./central";

export interface CabInfo {
  /** drawing id if active */
  activeMatch: CompoundSetId | string | null;
  name: string;
  id: string;
}

/**
 * Settings that belong to the event as a whole rather than to any one draw
 * config: either because they state a rule the whole event plays by, or
 * because letting two configs disagree about them just produces an
 * inconsistent screen. Unlike configs, there is exactly one of these per room,
 * and it is shared with everyone connected to it.
 */
export interface EventSettings {
  /**
   * A chart drawn anywhere in this event's history can never be drawn again.
   * Enforced twice over: draws exclude used charts up front, and the reducer
   * refuses a draw that would reuse one — which is what stops two cabs drawing
   * the same chart before either has seen the other's draw.
   */
  preventChartReuse: boolean;
  showMaxScore: boolean;
  showPlayerAndRoundLabels: boolean;
  /**
   * What every gauntlet scored draw in this room pays out, in the notation
   * `src/models/payout-scheme.ts` describes. A single draw can say otherwise,
   * and a round drawn from a bracket that carries its own table keeps that.
   */
  gauntletPayout: string;
}

export const defaultEventSettings: EventSettings = {
  preventChartReuse: false,
  showMaxScore: false,
  showPlayerAndRoundLabels: true,
  gauntletPayout: DEFAULT_PAYOUT_SCHEME,
};

/** a player on the event's players list; name fields follow start.gg's keys */
export interface PlayerInfo {
  id: string;
  gamerTag: string;
  /** sponsor/team prefix, shown by start.gg as "PREFIX | gamerTag" */
  prefix?: string;
  /** set when the player was imported from start.gg */
  startggEntrantId?: string;
}

export interface PlayersSettings {
  /** when true, player names on draws must be picked from the players list */
  requirePlayersFromList?: boolean;
  players?: PlayerInfo[];
}

interface EventState {
  eventName: string;
  settings: EventSettings;
  cabs: Record<string, CabInfo>;
  obsLabels: Record<string, { label: string; value: string }>;
  obsCss: string;
  players: PlayersSettings;
}

const initialState: EventState = {
  eventName: "",
  settings: defaultEventSettings,
  cabs: {
    default: {
      id: "default",
      name: "Primary Cab",
      activeMatch: null,
    },
  },
  obsLabels: {},
  obsCss: `h1 {
  /* add text styles here */
}`,
  players: {
    requirePlayersFromList: false,
    players: [],
  },
};

export const eventSlice = createSlice({
  name: "event",
  initialState,
  reducers: {
    /** add a cab with its name */
    addCab: {
      // the id must be minted here rather than in the reducer: actions
      // replay on the party server and other clients, and every replica
      // has to produce an identical cab
      prepare(name: string) {
        return { payload: { name, id: nanoid(5) } };
      },
      reducer(state, action: PayloadAction<{ name: string; id: string }>) {
        state.cabs[action.payload.id] = {
          id: action.payload.id,
          name: action.payload.name,
          activeMatch: null,
        };
      },
    },
    removeCab(state, action: PayloadAction<string>) {
      delete state.cabs[action.payload];
    },
    clearCabAssignment(state, action: PayloadAction<string>) {
      const cab = state.cabs[action.payload];
      if (!cab) return;
      cab.activeMatch = null;
    },
    assignMatchToCab(
      state,
      action: PayloadAction<{ cabId: string; matchId: string }>,
    ) {
      const cab = state.cabs[action.payload.cabId];
      if (!cab) return;
      cab.activeMatch = action.payload.matchId;
    },
    assignSetToCab(
      state,
      action: PayloadAction<{ cabId: string; matchId: CompoundSetId }>,
    ) {
      const cab = state.cabs[action.payload.cabId];
      if (!cab) return;
      cab.activeMatch = action.payload.matchId;
    },
    updateLabel(
      state,
      action: PayloadAction<{ id: string; value: string; label: string }>,
    ) {
      state.obsLabels[action.payload.id] = {
        label: action.payload.label,
        value: action.payload.value,
      };
    },
    removeLabel(state, action: PayloadAction<{ id: string }>) {
      delete state.obsLabels[action.payload.id];
    },
    updateObsCss(state, action: PayloadAction<string>) {
      state.obsCss = action.payload;
    },
    updateSettings(state, action: PayloadAction<Partial<EventSettings>>) {
      Object.assign(state.settings, action.payload);
    },
    setRequirePlayersFromList(state, action: PayloadAction<boolean>) {
      state.players.requirePlayersFromList = action.payload;
    },
    /**
     * Adds start.gg entrants to the players list. A player already in the list
     * with the same start.gg entrant id is replaced by the incoming record,
     * but keeps its existing id so references to that player stay valid.
     */
    importStartggPlayers: {
      // ids are minted here rather than in the reducer: actions replay on the
      // party server and other clients, and every replica has to match
      prepare(
        entrants: Array<{ id: string; gamerTag: string; prefix?: string }>,
      ) {
        return {
          payload: entrants.map(
            (e): PlayerInfo => ({
              id: nanoid(8),
              gamerTag: e.gamerTag,
              ...(e.prefix ? { prefix: e.prefix } : {}),
              startggEntrantId: e.id,
            }),
          ),
        };
      },
      reducer(state, action: PayloadAction<PlayerInfo[]>) {
        const players = (state.players.players ??= []);
        for (const incoming of action.payload) {
          const idx = players.findIndex(
            (p) => p.startggEntrantId === incoming.startggEntrantId,
          );
          if (idx >= 0) {
            players[idx] = { ...incoming, id: players[idx].id };
          } else {
            players.push(incoming);
          }
        }
      },
    },
    /**
     * Edits a player's name fields and start.gg entrant id. The id is left
     * alone, since it's what references hold onto. Changing the entrant id
     * changes which start.gg entrant a re-import matches to this player.
     */
    updatePlayer(
      state,
      action: PayloadAction<{
        id: string;
        gamerTag: string;
        prefix?: string;
        startggEntrantId?: string;
      }>,
    ) {
      const player = state.players.players?.find(
        (p) => p.id === action.payload.id,
      );
      if (!player) return;
      player.gamerTag = action.payload.gamerTag;
      if (action.payload.prefix) {
        player.prefix = action.payload.prefix;
      } else {
        delete player.prefix;
      }
      if (action.payload.startggEntrantId) {
        player.startggEntrantId = action.payload.startggEntrantId;
      } else {
        delete player.startggEntrantId;
      }
    },
    /**
     * Adds one player by hand. The caller mints the id, so the action carries
     * it and every replica stores the same one.
     */
    addPlayer(state, action: PayloadAction<PlayerInfo>) {
      const players = (state.players.players ??= []);
      if (players.some((p) => p.id === action.payload.id)) return;
      players.push(action.payload);
    },
    removePlayer(state, action: PayloadAction<string>) {
      const players = state.players.players;
      if (!players) return;
      state.players.players = players.filter((p) => p.id !== action.payload);
    },
  },
  extraReducers(builder) {
    builder.addCase(mergeDraws, (state, { payload }) => {
      for (const cab of Object.values(state.cabs)) {
        if (
          Array.isArray(cab.activeMatch) &&
          cab.activeMatch[0] === payload.drawingId
        ) {
          cab.activeMatch[1] = payload.newSubdrawId;
        }
      }
    });
  },
  selectors: {
    allCabs: createSelector([(state: EventState) => state.cabs], (cabs) => {
      return Object.values(cabs);
    }),
  },
});

export function addObsLabels(state: EventState) {
  if (!state.obsLabels) {
    state.obsLabels = {};
  }
}

export function addPlayersSettings(state: EventState) {
  if (!state.players) {
    state.players = {};
  }
}
