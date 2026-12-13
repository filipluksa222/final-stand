import { createHash, randomUUID } from "node:crypto";
import { config } from "../shared/config.ts";
import type { Difficulty, Result, SavedGame } from "../shared/protocol.ts";
import { type Boundary, exact, integer, validCheckpoint } from "./checkpoint.ts";
import { InvalidProfile, uuid, validId } from "./profiles.ts";

export interface TeamFile {
  version: 1 | 2;
  teamId: string;
  owners: [string, string];
  runId: string;
  revision: string;
  save: (SavedGame & { players: Boundary[]; remaining: number }) | null;
}
export function teamId(owners: string[]) {
  if (owners.length !== 2 || owners[0] === owners[1] || !owners.every(validId))
    throw new InvalidProfile();
  return createHash("sha256").update(owners.slice().sort().join(":")).digest("hex");
}
export function validateTeam(value: unknown, id: string) {
  const file = value as TeamFile;
  if (
    !exact(file, ["version", "teamId", "owners", "runId", "revision", "save"]) ||
    (file.version !== 1 && file.version !== 2) ||
    !Array.isArray(file.owners) ||
    teamId(file.owners) !== id ||
    file.teamId !== id ||
    !uuid(file.runId) ||
    !uuid(file.revision)
  )
    throw new InvalidProfile();
  const c = file.save;
  if (c !== null) {
    if (
      !exact(c, ["difficulty", "completed", "next", "savedAt", "remaining", "players"]) ||
      !integer(c.remaining, file.version === 1 ? 600 : config.breakTicks, 1) ||
      !Array.isArray(c.players) ||
      c.players.length !== 2
    )
      throw new InvalidProfile();
    file.owners.forEach((profileId, index) => {
      const b = c.players[index];
      if (
        !b ||
        !exact(b, ["ticks", "completed", "position", "combat", "balance", "score"]) ||
        b.ticks !== c.players[0]?.ticks ||
        b.completed !== c.completed ||
        !validCheckpoint(
          {
            ...b,
            version: file.version === 1 ? 2 : 3,
            runId: file.runId,
            profileId,
            savedAt: c.savedAt,
            next: c.next,
            difficulty: c.difficulty,
          },
          profileId,
          file.runId,
          true,
        )
      )
        throw new InvalidProfile();
    });
  }
  return file;
}

// Only the server holds this handle. A new lobby always loads the current revision.
export class TeamRun {
  readonly choiceId = randomUUID();
  owners: [string, string];
  previous?: TeamFile;
  choice?: "continue" | "replace";
  durableWave = 0;
  pending = 0;
  lastManual = -1;
  write: (file: TeamFile, results?: Map<string, Result>) => void;
  constructor(owners: [string, string], previous: TeamFile | undefined, write: TeamRun["write"]) {
    this.owners = owners;
    this.previous = previous;
    this.write = write;
  }
  get waiting() {
    return !!this.previous?.save && !this.choice;
  }
  get restored() {
    return this.choice === "continue" ? this.previous?.save : undefined;
  }
  select(choice: "continue" | "replace") {
    if (!this.previous?.save || !this.waiting || !(choice === "continue" || choice === "replace"))
      return false;
    this.choice = choice;
    if (choice === "continue") {
      this.owners = this.previous.owners;
      this.durableWave = this.previous.save.completed;
    }
    return true;
  }
  file(runId: string, save: TeamFile["save"]): TeamFile {
    return {
      version: 2,
      teamId: teamId(this.owners),
      owners: this.owners,
      revision: randomUUID(),
      runId,
      save,
    };
  }
  checkpoint(runId: string, difficulty: Difficulty, players: Boundary[], remaining: number) {
    const first = players[0];
    if (!first) return;
    const completed = first.completed;
    this.write(
      this.file(runId, {
        difficulty,
        players,
        remaining,
        completed,
        next: completed + 1,
        savedAt: Date.now(),
      }),
    );
  }
}
