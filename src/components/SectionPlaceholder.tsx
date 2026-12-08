import { navItems } from "@/lib/navigation";

export default function SectionPlaceholder({ href }: { href: string }) {
  const item = navItems.find((i) => i.href === href);

  if (!item) {
    return null;
  }

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-bold text-blue-900 md:text-3xl">
        {item.label}
      </h1>
      <p className="mt-2 text-slate-600">{item.description}</p>

      <div className="mt-8 rounded-lg border border-dashed border-teal-400 bg-teal-50 p-6">
        <p className="font-semibold text-teal-800">Coming soon</p>
        <p className="mt-1 text-sm text-teal-900">
          This section will be built in Phase {item.phase} of the project.
        </p>
      </div>
    </div>
  );
}