import { defineConfig } from "@playwright/test";

const ci = Boolean(process.env.CI);

export default defineConfig({
    testDir: ".",
    forbidOnly: true,
    fullyParallel: true,
    reporter: ci ? [["list"], ["github"], ["html", { open: "never" }]] : "list",
    use: {
        trace: ci ? "retain-on-failure" : "off",
    },
});
