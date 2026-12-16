import { Runtime } from "./sunbird/runtime.ts";
import { Controls } from "./sunbird/controls.ts";
import { incoming } from "./sunbird/incoming.ts";
import { outgoing } from "./sunbird/outgoing.ts";

const runtime = new Runtime();
const controls = new Controls(runtime);
incoming(runtime, controls);
outgoing(runtime, controls);
runtime.start(key => void controls.open(key), () => controls.refresh());
