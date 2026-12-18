type PageHeaderProps = {
  title: string;
  subtitle: string;
  badge?: string;
};

export function PageHeader({ title, subtitle, badge }: PageHeaderProps) {
  return (
    <header className="workspace-header">
      <div>
        <h1 className="workspace-title">{title}</h1>
        <p className="workspace-subtitle">{subtitle}</p>
      </div>
      {badge ? <div className="badge">{badge}</div> : null}
    </header>
  );
}
