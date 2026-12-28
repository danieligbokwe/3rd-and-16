"use client";

import type { ReactNode } from "react";
import { Choices } from "@/components/Choices";
import { useChoiceParam } from "@/components/useAddress";

type Props = {
  /** What it is called in the address, as in ?field=rushing. */
  name: string;
  label: string;
  views: { key: string; label: string; content: ReactNode }[];
};

/** Views that share one place on the page, such as throws and runs. With one view, only that. */
export function Switch({ name, label, views }: Props) {
  const [chosen, choose] = useChoiceParam(
    name,
    views.map(({ key }) => key),
  );
  return (
    <>
      {views.length > 1 && (
        <Choices label={label} name={name} options={views} chosen={chosen} onChoose={choose} />
      )}
      {views.map(({ key, content }) => (
        <div key={key} hidden={key !== chosen}>
          {content}
        </div>
      ))}
    </>
  );
}
