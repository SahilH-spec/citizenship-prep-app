import scenesFile from "../../content/interview-scenes.json";

export interface Scene {
  id: string;
  topic: string;
  mode: "open" | "action" | "commitment" | "personal" | "sensitive" | "learner_initiates";
  prompt: string;
  alternate: string | null;
  expected_response_type: string;
  listen_for: string;
}

export const scenes = (scenesFile as { scenes: Scene[] }).scenes;
/** Scenes the officer can say out loud (not the learner-initiated repair practice). */
export const officerScenes = scenes.filter((s) => s.mode !== "learner_initiates");
export const repairScenes = scenes.filter((s) => s.mode === "learner_initiates");
