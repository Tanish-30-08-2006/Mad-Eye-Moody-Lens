export interface TabItem<T extends string> {
  id: T;
  label: string;
  count?: string | number;
}

interface TabsProps<T extends string> {
  items: ReadonlyArray<TabItem<T>>;
  activeId: T;
  onChange: (id: T) => void;
  ariaLabel: string;
  className?: string;
}

/** Underline tab bar with accessible tablist semantics and active blue indicator. */
export function Tabs<T extends string>({
  items,
  activeId,
  onChange,
  ariaLabel,
  className = "",
}: TabsProps<T>) {
  return (
    <div className={`mml-tabs ${className}`.trim()} role="tablist" aria-label={ariaLabel}>
      {items.map((item) => {
        const active = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            className={`mml-tab ${active ? "is-active" : ""}`}
            onClick={() => onChange(item.id)}
          >
            <span>{item.label}</span>
            {item.count !== undefined && <span className="mml-mono">{item.count}</span>}
          </button>
        );
      })}
    </div>
  );
}
