import test from "node:test";
import assert from "node:assert/strict";
import {
  buildUrlForView,
  computeHistoryLocationSync,
  computeNavigationTransition,
  resolveViewFromLocation,
} from "../src/utils/app-navigation.ts";

test("Resolves view consistently on initial load and refresh from hash or pathname", () => {
  assert.equal(resolveViewFromLocation({ pathname: "/", hash: "" }), "main");
  assert.equal(resolveViewFromLocation({ pathname: "/", hash: "#analyse" }), "main");
  assert.equal(
    resolveViewFromLocation({ pathname: "/", hash: "#file-signature-analyzer" }),
    "signature"
  );
  assert.equal(
    resolveViewFromLocation({ pathname: "/file-signature-analyzer", hash: "" }),
    "signature"
  );
  assert.equal(resolveViewFromLocation({ pathname: "/", hash: "#hex-viewer" }), "hex");
  assert.equal(resolveViewFromLocation({ pathname: "/hex-viewer", hash: "" }), "hex");
  assert.equal(resolveViewFromLocation({ pathname: "/", hash: "#exif-viewer" }), "exif");
  assert.equal(resolveViewFromLocation({ pathname: "/", hash: "#sha256-generator" }), "sha256");
  assert.equal(
    resolveViewFromLocation({ pathname: "/", hash: "#duplicate-detection" }),
    "duplicate"
  );
});

test("Centralized navigation synchronizes view and URL consistently and avoids duplicate history", () => {
  const sigLoc = { pathname: "/", search: "", hash: "#file-signature-analyzer" };
  const toHex = computeNavigationTransition("hex", sigLoc);
  assert.equal(toHex.view, "hex");
  assert.equal(toHex.url, "/#hex-viewer");
  assert.equal(toHex.shouldPushHistory, true);
  assert.equal(toHex.clearHexLaunchContext, true);

  const hexLoc = { pathname: "/", search: "?ref=1", hash: "#hex-viewer" };
  const toHome = computeNavigationTransition("main", hexLoc);
  assert.equal(toHome.view, "main");
  assert.equal(toHome.url, "/?ref=1");
  assert.equal(toHome.shouldPushHistory, true);
  assert.equal(toHome.clearHexLaunchContext, true);

  // Already on normalized target URL -> does not push redundant history entry
  const sameView = computeNavigationTransition("hex", {
    pathname: "/",
    search: "",
    hash: "#hex-viewer",
  });
  assert.equal(sameView.shouldPushHistory, false);
  assert.equal(buildUrlForView("signature", { pathname: "/hex-viewer", search: "" }), "/#file-signature-analyzer");
});

test("Preserves Hex Viewer launch context only on explicit Signature->Hex handoff and clears stale context", () => {
  const sigLoc = { pathname: "/", search: "", hash: "#file-signature-analyzer" };

  // Explicit "Inspect Bytes in Hex Viewer" handoff preserves launch context
  const handoff = computeNavigationTransition("hex", sigLoc, { preserveHexLaunchContext: true });
  assert.equal(handoff.view, "hex");
  assert.equal(handoff.url, "/#hex-viewer");
  assert.equal(handoff.clearHexLaunchContext, false);

  // Navigating away clears stale launch context
  const hexLoc = { pathname: "/", search: "", hash: "#hex-viewer" };
  assert.equal(computeNavigationTransition("signature", hexLoc).clearHexLaunchContext, true);
  assert.equal(computeNavigationTransition("main", hexLoc).clearHexLaunchContext, true);

  // Independent navigation to Hex Viewer clears any prior launch context
  assert.equal(computeNavigationTransition("hex", sigLoc).clearHexLaunchContext, true);

  // Browser back/forward traversal always clears stale launch context and restores target view
  const backToSig = computeHistoryLocationSync({ pathname: "/", hash: "#file-signature-analyzer" });
  assert.equal(backToSig.view, "signature");
  assert.equal(backToSig.clearHexLaunchContext, true);

  const forwardToHex = computeHistoryLocationSync({ pathname: "/", hash: "#hex-viewer" });
  assert.equal(forwardToHex.view, "hex");
  assert.equal(forwardToHex.clearHexLaunchContext, true);
});
