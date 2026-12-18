import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import CrmFooter from "./CrmFooter";

afterEach(cleanup);

describe("CrmFooter", () => {
  it("shows the current year, MYR mark, and company website link", async () => {
    render(<CrmFooter />);

    expect(await screen.findByText(`© ${new Date().getFullYear()} Lead Pilot – CRM and sales automation`)).toBeInTheDocument();
    const companyLink = screen.getByRole("link", { name: "appmyr.com" });
    expect(companyLink).toHaveAttribute("href", "https://appmyr.com/");
    expect(companyLink.querySelector("img")).toHaveAttribute("src", "/myrlogo.jpeg");
  });
});
