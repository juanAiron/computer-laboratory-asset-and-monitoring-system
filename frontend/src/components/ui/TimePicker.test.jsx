// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TimePicker } from "./TimePicker";

afterEach(cleanup);

describe("TimePicker", () => {
  it("shows a scrollable half-hour list and updates the selected time", () => {
    const onChange = vi.fn();
    render(
      <TimePicker
        id="start-time"
        label="Start time"
        value="08:00"
        onChange={onChange}
        minTime="07:30"
        maxTime="09:00"
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Start time: 8:00 AM" }));

    expect(screen.getByRole("option", { name: "7:30 AM" })).toBeTruthy();
    expect(screen.getByRole("option", { name: "9:00 AM" })).toBeTruthy();
    expect(screen.queryByRole("option", { name: "7:00 AM" })).toBeNull();

    fireEvent.click(screen.getByRole("option", { name: "9:00 AM" }));

    expect(onChange).toHaveBeenCalledWith("09:00");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("includes the exact maximum time when it falls outside the step interval", () => {
    render(
      <TimePicker
        id="end-time"
        label="End time"
        value="23:55"
        onChange={vi.fn()}
        minTime="00:00"
        maxTime="23:59"
        stepMinutes={5}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "End time: 11:55 PM" }));

    expect(screen.getByRole("option", { name: "11:59 PM" })).toBeTruthy();
  });

  it("participates in required time validation", () => {
    const { container } = render(
      <TimePicker
        id="start-time"
        label="Start time"
        value=""
        onChange={vi.fn()}
        required
      />,
    );

    const nativeInput = container.querySelector('input[type="time"]');
    expect(nativeInput.validity.valueMissing).toBe(true);
    fireEvent.invalid(nativeInput);

    expect(screen.getByRole("alert").textContent).toBe(
      "Choose a time before continuing.",
    );
    expect(
      screen.getByRole("button", { name: "Start time" }).getAttribute("aria-invalid"),
    ).toBe("true");
  });
});
