import type { ReactNode } from "react";

export const Card = ({ title, actions, children, className = "" }: { title?: string; actions?: ReactNode; children: ReactNode; className?: string }) => (
    <section className={`elev-card ${className}`}>
        {(title || actions) && (
            <div className="elev-card-head">
                {title && <h2 className="elev-card-title">{title}</h2>}
                {actions}
            </div>
        )}
        {children}
    </section>
);
