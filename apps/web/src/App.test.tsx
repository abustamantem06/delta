import { render, screen } from "@testing-library/react";
import { App } from "./App";

it("renders the product name and the Riot legal footer", () => {
  render(<App />);
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("delta");
  expect(screen.getByRole("contentinfo")).toHaveTextContent("isn't endorsed by Riot Games");
});
