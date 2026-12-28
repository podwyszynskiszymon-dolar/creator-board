"use client";

import { useState, type ComponentProps } from "react";
import { Checkbox as KitCheckbox, cn } from "szym-ui";

type CheckboxProps = Omit<ComponentProps<typeof KitCheckbox>, "className" | "render" | "nativeButton"> & {
  className?: string;
};

/**
 * The app's checkbox: szym-ui's Checkbox. It is drawn as a real <button>, so a
 * <fieldset disabled> around it (boards shared as "view only") switches it off
 * too.
 *
 * In a form it sends "on" under its name, like a normal checkbox. We add that
 * field ourselves: after a form is sent, React resets it, and the kit's own hidden
 * field would go back to its first value while the box still shows your choice.
 */
export function Checkbox({ className, name, checked, defaultChecked = false, onCheckedChange, ...props }: CheckboxProps) {
  // Used when the screen does not keep the value itself (no "checked" given).
  const [ownChecked, setOwnChecked] = useState(defaultChecked);
  const isOn = checked ?? ownChecked;

  const box = (
    <KitCheckbox
      {...props}
      checked={isOn}
      onCheckedChange={(next, details) => {
        setOwnChecked(next);
        onCheckedChange?.(next, details);
      }}
      nativeButton
      render={<button type="button" />}
      className={cn(
        "relative size-5 border-border-input-hover bg-card disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:size-3.5",
        // Phones: an invisible edge makes the tap area 40px.
        "max-md:after:absolute max-md:after:-inset-2.5 max-md:after:content-['']",
        className,
      )}
    />
  );
  return (
    <>
      {box}
      {name && isOn && <input type="hidden" name={name} value="on" />}
    </>
  );
}
