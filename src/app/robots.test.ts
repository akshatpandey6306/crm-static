import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { proxy } from "../proxy";
import robots from "./robots";

describe("robots route", () => {
  it("disallows crawling the private CRM workspace", () => {
    expect(robots()).toEqual({ rules: { userAgent: "*", disallow: "/" } });
  });

  it("is reachable without a CRM session", () => {
    const response = proxy(new NextRequest("http://localhost/robots.txt"));
    expect(response.status).toBe(200);
  });
});
