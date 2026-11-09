import { installDom } from "./test-dom";

/* Base UI reads the DOM when its modules first load, so static-markup tests
   must not load them before the DOM tests install one. */
installDom();
