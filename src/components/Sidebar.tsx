"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { navItems } from "@/lib/navigation";

export default function Sidebar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  function isActive(href: string) {
    return href === "/" ? pathname === "/" : pathname.startsWith(href);
  }

  return (
    <>
      {/* Top bar: phones only */}
      <header className="flex items-center justify-between bg-blue-900 px-4 py-3 text-white md:hidden">
        <span className="text-lg font-semibold">ClinicaAI</span>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-label="Open or close the menu"
          aria-expanded={open}
          className="rounded border border-white/40 px-3 py-1 text-sm"
        >
          {open ? "Close" : "Menu"}
        </button>
      </header>

      {/* Sidebar: always visible on larger screens */}
      <aside
        className={`${
          open ? "block" : "hidden"
        } w-full shrink-0 bg-blue-900 text-white md:sticky md:top-0 md:block md:h-screen md:w-64 md:overflow-y-auto`}
      >
        <div className="hidden px-5 py-6 md:block">
          <p className="text-2xl font-bold tracking-tight">ClinicaAI</p>
          <p className="mt-1 text-xs uppercase tracking-widest text-teal-200">
            Learn. Understand. Practise. Excel.
          </p>
        </div>

        <nav aria-label="Main navigation" className="px-3 pb-6">
          <ul className="space-y-1">
            {navItems.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className={`block rounded-md px-3 py-2 text-sm transition-colors ${
                    isActive(item.href)
                      ? "bg-teal-500 font-semibold text-white"
                      : "text-blue-100 hover:bg-blue-800"
                  }`}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
    </>
  );
}