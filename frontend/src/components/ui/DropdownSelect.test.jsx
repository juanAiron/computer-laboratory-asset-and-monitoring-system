// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DropdownSelect } from "./DropdownSelect";

afterEach(cleanup);

describe("DropdownSelect", () => {
  it("uses themed hover and selected states and returns the selected value", () => {
    const onValueChange = vi.fn();
    render(
      <DropdownSelect
        id="lab-room"
        value="d424"
        onValueChange={onValueChange}
        aria-label="Lab room"
      >
        <option value="d223">D223</option>
        <option value="d424">D424 (Knowledge Center)</option>
      </DropdownSelect>,
    );

    fireEvent.click(screen.getByRole("combobox", { name: "Lab room" }));

    expect(screen.getByRole("listbox").className).toContain("z-[120]");
    const hoverOption = screen.getByRole("option", { name: "D223" });
    const selectedOption = screen.getByRole("option", {
      name: "D424 (Knowledge Center)",
    });
    expect(hoverOption.className).toContain("hover:bg-lime-cream");
    expect(selectedOption.className).toContain("bg-fern");

    fireEvent.click(hoverOption);

    expect(onValueChange).toHaveBeenCalledWith("d223");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("does not reposition the menu when the menu itself is scrolled", () => {
    const scrollIntoView = vi.fn();
    const originalDescriptor = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      "scrollIntoView",
    );
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
      configurable: true,
      value: scrollIntoView,
    });

    try {
      render(
        <DropdownSelect
          value="d424"
          onValueChange={vi.fn()}
          aria-label="Lab room"
        >
          <option value="d223">D223</option>
          <option value="d424">D424</option>
        </DropdownSelect>,
      );
      fireEvent.click(screen.getByRole("combobox", { name: "Lab room" }));
      const listbox = screen.getByRole("listbox");

      expect(scrollIntoView).toHaveBeenCalledTimes(1);
      fireEvent.scroll(listbox);
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(
          HTMLElement.prototype,
          "scrollIntoView",
          originalDescriptor,
        );
      } else {
        delete HTMLElement.prototype.scrollIntoView;
      }
    }
  });

  it("shows category examples beneath the category name", () => {
    render(
      <DropdownSelect
        value="computers"
        onValueChange={vi.fn()}
        aria-label="Category"
      >
        <option value="computers" data-description="Desktop computers, laptops">
          Computers
        </option>
      </DropdownSelect>,
    );

    fireEvent.click(screen.getByRole("combobox", { name: "Category" }));

    expect(screen.getByText("Examples: Desktop computers, laptops")).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "Category" }).textContent).toBe(
      "Computers",
    );
  });

  it("allows roomier menus for descriptive option lists", () => {
    render(
      <DropdownSelect
        value="computers"
        onValueChange={vi.fn()}
        aria-label="Category"
        menuMinWidth={320}
      >
        <option value="computers" data-description="Desktop computers, laptops">
          Computers
        </option>
      </DropdownSelect>,
    );

    fireEvent.click(screen.getByRole("combobox", { name: "Category" }));

    expect(screen.getByRole("listbox").style.width).toBe("320px");
  });

  it("allows a custom trigger width when full width is disabled", () => {
    render(
      <DropdownSelect
        value="student"
        onValueChange={vi.fn()}
        aria-label="Role"
        fullWidth={false}
        className="w-[168px]"
      >
        <option value="student">Student</option>
      </DropdownSelect>,
    );

    const trigger = screen.getByRole("combobox", { name: "Role" });
    expect(trigger.classList.contains("w-[168px]")).toBe(true);
    expect(trigger.classList.contains("w-auto")).toBe(false);
  });

  it("reports required-selection failures beside the custom dropdown", () => {
    const { container } = render(
      <DropdownSelect
        required
        value=""
        onValueChange={vi.fn()}
        aria-label="Laboratory"
      >
        <option value="">Select a lab</option>
        <option value="1">Lab 1</option>
      </DropdownSelect>,
    );

    const nativeSelect = container.querySelector("select");
    expect(nativeSelect.validity.valueMissing).toBe(true);
    fireEvent.invalid(nativeSelect);

    expect(screen.getByRole("alert").textContent).toBe(
      "Select an option before continuing.",
    );
    expect(
      screen.getByRole("combobox", { name: "Laboratory" }).getAttribute("aria-invalid"),
    ).toBe("true");
  });
});
