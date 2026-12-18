"use client";

import { useEffect, useState } from "react";

export default function CrmFooter() {
  const [currentYear, setCurrentYear] = useState<number | null>(null);

  useEffect(() => {
    setCurrentYear(new Date().getFullYear());
  }, []);

  return (
    <footer className="crm-footer">
      <span>© {currentYear ?? ""} Lead Pilot – CRM and sales automation</span>
      <span className="crm-footer-separator" aria-hidden="true">|</span>
      <span>Developed by Team MYR</span>
      <span className="crm-footer-separator" aria-hidden="true">|</span>
      <span>All Rights Reserved.</span>
      <span className="crm-footer-separator" aria-hidden="true">|</span>
      <a className="crm-footer-brand-link" href="https://appmyr.com/">
        <img src="/myrlogo.jpeg" alt="" />
        <span>appmyr.com</span>
      </a>
    </footer>
  );
}
