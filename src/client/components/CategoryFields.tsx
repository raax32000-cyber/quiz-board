import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";

export interface CategoryDraft {
  name: string;
  description: string;
  groupLabel: string;
}

/** Name, description and group, as the new-category dialog and the details form use them. */
export function CategoryFields({
  value,
  onChange,
  idPrefix,
}: {
  value: CategoryDraft;
  onChange: (next: CategoryDraft) => void;
  idPrefix: string;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor={`${idPrefix}-name`}>Name</Label>
        <Input
          id={`${idPrefix}-name`}
          value={value.name}
          maxLength={80}
          required
          onChange={(e) => onChange({ ...value, name: e.target.value })}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-description`}>Description</Label>
        <Input
          id={`${idPrefix}-description`}
          value={value.description}
          maxLength={200}
          onChange={(e) => onChange({ ...value, description: e.target.value })}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-group`}>Group</Label>
        <Input
          id={`${idPrefix}-group`}
          value={value.groupLabel}
          maxLength={60}
          placeholder="Geography, Sports…"
          onChange={(e) => onChange({ ...value, groupLabel: e.target.value })}
        />
      </div>
    </div>
  );
}
