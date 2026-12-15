import PatientBreadcrumb from "@/components/layout/PatientBreadcrumb";

type InformationPageProps = {
  title: string;
  description: string;
  sections: Array<{ title: string; body: string }>;
};

export default function InformationPage({
  title,
  description,
  sections,
}: InformationPageProps) {
  return (
    <section className="patient-page">
      <PatientBreadcrumb currentLabel={title} />
      <div className="patient-page-container py-8 md:py-10">
        <article className="patient-page-panel mx-auto max-w-4xl p-6 md:p-10">
          <h1 className="patient-page-title">{title}</h1>
          <p className="patient-page-description mt-3">{description}</p>
          <div className="mt-8 space-y-6">
            {sections.map((section) => (
              <section key={section.title}>
                <h2 className="patient-section-title">{section.title}</h2>
                <p className="mt-2 whitespace-pre-line text-sm leading-7 text-slate-600">
                  {section.body}
                </p>
              </section>
            ))}
          </div>
        </article>
      </div>
    </section>
  );
}
