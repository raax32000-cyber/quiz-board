import {
  ToggleGroup,
  ToggleGroupItem,
} from "@/client/components/ui/toggle-group";

export type PointValue = 200 | 400 | 600;

/** One of the three point values. */
export function PointsPicker({
  value,
  onChange,
}: {
  value: PointValue;
  onChange: (value: PointValue) => void;
}) {
  return (
    <ToggleGroup
      variant="outline"
      size="sm"
      spacing={0}
      aria-label="Points"
      value={[String(value)]}
      onValueChange={(next) => {
        const picked = Number(next[0]);
        if (picked === 200 || picked === 400 || picked === 600)
          onChange(picked);
      }}
    >
      {([200, 400, 600] as const).map((points) => (
        <ToggleGroupItem
          key={points}
          value={String(points)}
          data-testid={`points-${points}`}
          className="px-3 tabular-nums aria-pressed:bg-primary/15 aria-pressed:text-primary"
        >
          {points}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
