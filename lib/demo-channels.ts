import type { YoutubeChannelInput } from "./match";

// Sample subscriptions for /demo: well-known creators who post on YouTube and
// stream on Twitch. Only names and handles are given; they go through the real
// /api/match, so matches, confidence and live badges are computed live.
// youtubeId is just a stable key here (demo-*), not a real channel id.

const DEMO: [title: string, handle: string][] = [
  ["Ludwig", "@ludwig"],
  ["Pokimane", "@pokimane"],
  ["shroud", "@shroud"],
  ["xQc", "@xqc"],
  ["HasanAbi", "@hasanabi"],
  ["Sykkuno", "@sykkuno"],
  ["Valkyrae", "@valkyrae"],
  ["Disguised Toast", "@disguisedtoast"],
  ["LIRIK", "@lirik"],
  ["summit1g", "@summit1g"],
  ["TimTheTatman", "@timthetatman"],
  ["NICKMERCS", "@nickmercs"],
  ["DrLupo", "@drlupo"],
  ["Tfue", "@tfue"],
  ["CohhCarnage", "@cohhcarnage"],
  ["Sodapoppin", "@sodapoppin"],
  ["Asmongold", "@asmongold"],
  ["Mizkif", "@mizkif"],
  ["Kai Cenat", "@kaicenat"],
  ["Jynxzi", "@jynxzi"],
  ["tarik", "@tarik"],
  ["Fanum", "@fanum"],
  ["Quin69", "@quin69"],
  ["Northernlion", "@northernlion"],
  ["Ninja", "@ninja"],
  ["39daph", "@39daph"],
  ["Ironmouse", "@ironmouse"],
  ["Emiru", "@emiru"],
  ["Nmplol", "@nmplol"],
  ["Esfand", "@esfandtv"],
];

export const DEMO_CHANNELS: YoutubeChannelInput[] = DEMO.map(([title, handle]) => ({
  youtubeId: `demo-${handle.slice(1)}`,
  title,
  handle,
  descriptionTwitchLogins: [],
}));