"use client";
export const PrintButton = ({ label }: { label: string }) => <button type="button" className="btn-quiet" onClick={() => window.print()}>{label}</button>;
