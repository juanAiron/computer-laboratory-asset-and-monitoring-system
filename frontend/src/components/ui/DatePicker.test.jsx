// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DatePicker } from "./DatePicker";

afterEach(cleanup);

describe("DatePicker", () => {
  it("uses themed calendar controls and updates the chosen date", () => {
    const onValueChange = vi.fn();
    render(
      <DatePicker
        id="utilization-date"
        label="Utilization date"
        value="2026-12-06"
        onValueChange={onValueChange}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "Utilization date: December 6, 2026",
      }),
    );

    expect(
      screen.getByRole("dialog", { name: "Utilization date calendar" }),
    ).toBeTruthy();
    expect(screen.getByText("December 2026")).toBeTruthy();
    const selectedDay = screen.getByRole("button", {
      name: "December 6, 2026",
    });
    expect(selectedDay.getAttribute("aria-pressed")).toBe("true");
    expect(selectedDay.className).toContain("bg-fern");

    fireEvent.click(screen.getByRole("button", { name: "Next month" }));
    fireEvent.click(
      screen.getByRole("button", { name: "January 15, 2027" }),
    );

    expect(onValueChange).toHaveBeenCalledWith("2027-01-15");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("disables dates outside the supplied range", () => {
    render(
      <DatePicker
        label="Date"
        value="2026-12-06"
        minDate="2026-12-06"
        maxDate="2026-12-20"
        onValueChange={vi.fn()}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Date: December 6, 2026" }),
    );

    expect(
      screen.getByRole("button", { name: "December 5, 2026" }).disabled,
    ).toBe(true);
    expect(
      screen.getByRole("button", { name: "December 21, 2026" }).disabled,
    ).toBe(true);
  });

  it("disables weekdays outside the allowed weekday list", () => {
    render(
      <DatePicker
        label="Date"
        value="2026-12-07"
        allowedWeekdays={[1, 3, 5]}
        onValueChange={vi.fn()}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Date: December 7, 2026" }),
    );

    expect(
      screen.getByRole("button", { name: "December 7, 2026" }).disabled,
    ).toBe(false);
    expect(
      screen.getByRole("button", { name: "December 8, 2026" }).disabled,
    ).toBe(true);
    expect(
      screen.getByRole("button", { name: "December 9, 2026" }).disabled,
    ).toBe(false);
  });

  it("reports required-date failures at the custom picker", () => {
    const { container } = render(
      <DatePicker
        label="Utilization date"
        required
        value=""
        onValueChange={vi.fn()}
      />,
    );

    const nativeInput = container.querySelector('input[type="date"]');
    expect(nativeInput.validity.valueMissing).toBe(true);
    fireEvent.invalid(nativeInput);

    expect(screen.getByRole("alert").textContent).toBe(
      "Choose a date before continuing.",
    );
    expect(
      screen.getByRole("button", { name: "Utilization date" }).getAttribute("aria-invalid"),
    ).toBe("true");
  });
});
