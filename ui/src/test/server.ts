import { setupServer } from "msw/node";

/** The API as the tests see it; each test installs the handlers for its state. */
export const server = setupServer();
