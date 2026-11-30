import {createMemoryHistory, createRootRoute, createRouter, RouterProvider} from "@tanstack/react-router";
import {TanstackProvider} from "fumadocs-core/framework/tanstack";
import {afterEach, expect, test} from "vite-plus/test";
import {render} from "vitest-browser-react";
import {setTheme} from "../../../test/a11y.ts";
import {m} from "@/paraglide/messages";
import {Provider} from "../layout/shared/provider";
import {ThemeToggle} from "../theme-toggle";

async function renderInProvider(): Promise<Awaited<ReturnType<typeof render>>> {
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <TanstackProvider>
          <Provider>
            <ThemeToggle />
          </Provider>
        </TanstackProvider>
      ),
    }),
    history: createMemoryHistory(),
  });
  await router.load();
  return render(<RouterProvider router={router} />);
}

afterEach(() => {
  setTheme("light");
});

test("toggling flips the dark class and data-theme on the document", async () => {
  const screen = await renderInProvider();
  const root = document.documentElement;
  const toggle = screen.getByRole("button", {name: m.toggleTheme()});

  await toggle.click();
  expect([root.classList.contains("dark"), root.getAttribute("data-theme")]).toEqual([true, "dark"]);

  await toggle.click();
  expect([root.classList.contains("dark"), root.getAttribute("data-theme")]).toEqual([false, "light"]);
});
