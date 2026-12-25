"use client";

import { Component, type ReactNode } from "react";

type Props = { children: ReactNode; fallback?: ReactNode };

/** Ошибка в украшении убирает только украшение, а не всю страницу. Класс —
 * потому что перехватывать ошибки отрисовки React умеет только в классах. */
export default class HolidayBoundary extends Component<Props, { hasFailed: boolean }> {
  state = { hasFailed: false };

  static getDerivedStateFromError() {
    return { hasFailed: true };
  }

  render() {
    return this.state.hasFailed ? (this.props.fallback ?? null) : this.props.children;
  }
}
