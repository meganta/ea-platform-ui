// SEAM dashboard strings (EN/AR), spread into DELIVERABLES_TRANSLATIONS.
// Axis, level, check and output names come from the backend in both languages.

type Entry = { EN: string; AR: string }
const e = (EN: string, AR: string): Entry => ({ EN, AR })

export const SEAM_OUTCOMES = ['REPORT', 'CERTIFICATE'] as const
export const SEAM_GAP_KINDS = ['OUTPUT_MISSING', 'OUTPUT_INCOMPLETE', 'OUTPUT_UNAPPROVED', 'TOOL_BELOW_TARGET'] as const

export const SEAM_TRANSLATIONS: Record<string, Entry> = {
  'dout.tab.seam': e('SEAM maturity axes', 'محاور مقياس النضج'),
  'seam.title': e('EA maturity measure (SEAM): where we stand on each axis', 'مقياس نضج البنية المؤسسية: وضعنا في كل محور'),
  'seam.subtitle': e('Measured today from our documents and our records in ArchMind', 'محسوب اليوم من وثائقنا وسجلاتنا في ArchMind'),
  'seam.help': e('Each axis gets two scores: documents = the average completeness of the required outputs that belong to the axis (an output not uploaded counts as zero); tool = how far our ArchMind records reach the guidance targets ArchMind sets for the axis. The axis achievement is their average. A fact that cannot be read is shown as not measured, never as zero.', 'كل محور له درجتان: الوثائق = متوسط اكتمال المخرجات المطلوبة التابعة للمحور (المخرج غير المرفوع يحسب صفر)، والأداة = مدى وصول سجلاتنا في ArchMind للأهداف الإرشادية التي يضعها ArchMind للمحور. إنجاز المحور هو متوسطهما. أي معلومة لا يمكن قراءتها تظهر غير مقاسة وليست صفر.'),
  'seam.refresh': e('Measure again', 'إعادة القياس'),
  'seam.loading': e('Measuring…', 'جاري القياس…'),
  'seam.error': e('Could not load the measure', 'تعذر تحميل المقياس'),
  'seam.overall': e('Overall achievement', 'الإنجاز العام'),
  'seam.weakest': e('Weakest axis', 'المحور الأضعف'),
  'seam.gaps_total': e('Open gaps', 'الفجوات المفتوحة'),
  'seam.level_note': e('This is our own reading to prepare for the assessment. The SEAM level itself is set by the DGA assessment, not by ArchMind.', 'هذه قراءتنا الذاتية للاستعداد للتقييم. مستوى النضج نفسه تحدده هيئة الحكومة الرقمية في تقييمها وليس ArchMind.'),
  'seam.levels': e('Maturity levels', 'مستويات النضج'),
  'seam.levels_help': e('The DGA scale: level 1 ends with a report, levels 2 to 5 with a certificate, each valid for the period shown.', 'مقياس الهيئة: المستوى الأول ينتهي بتقرير، والمستويات من 2 إلى 5 بشهادة، صالحة للمدة الموضحة.'),
  'seam.outcome.REPORT': e('Report', 'تقرير'),
  'seam.outcome.CERTIFICATE': e('Certificate', 'شهادة'),
  'seam.documents': e('Documents: {uploaded} of {total} uploaded, {approved} approved', 'الوثائق: {uploaded} من {total} مرفوعة، {approved} معتمدة'),
  'seam.tool': e('Tool records: {measured} of {total} checks measured', 'سجلات الأداة: {measured} من {total} فحوص مقاسة'),
  'seam.not_measured': e('not measured', 'غير مقاس'),
  'seam.show': e('Details and gaps ({gaps})', 'التفاصيل والفجوات ({gaps})'),
  'seam.hide': e('Hide details', 'إخفاء التفاصيل'),
  'seam.outputs': e('Required outputs of this axis', 'المخرجات المطلوبة لهذا المحور'),
  'seam.outputs_help': e('Open an output to upload a version, see its gaps or record its approval.', 'افتح المخرج لرفع نسخة أو عرض فجواته أو تسجيل اعتماده.'),
  'seam.out.missing': e('not uploaded', 'لم يرفع'),
  'seam.out.approved': e('approved', 'معتمد'),
  'seam.checks': e('Checks from our ArchMind records', 'فحوص من سجلاتنا في ArchMind'),
  'seam.checks_help': e('Targets are guidance set by ArchMind to show progress, not DGA thresholds.', 'الأهداف إرشادية يضعها ArchMind لتوضيح التقدم وليست حدود الهيئة.'),
  'seam.check': e('Check', 'الفحص'),
  'seam.value': e('Today', 'اليوم'),
  'seam.target': e('Target', 'الهدف'),
  'seam.reached': e('Reached', 'المتحقق'),
  'seam.gaps': e('What is missing', 'ما ينقصنا'),
  'seam.no_gaps': e('Nothing missing on this axis.', 'لا ينقص شيء في هذا المحور.'),
  'seam.gap.OUTPUT_MISSING': e('Not uploaded', 'لم يرفع'),
  'seam.gap.OUTPUT_INCOMPLETE': e('Incomplete', 'غير مكتمل'),
  'seam.gap.OUTPUT_UNAPPROVED': e('Not approved', 'غير معتمد'),
  'seam.gap.TOOL_BELOW_TARGET': e('Below target', 'دون الهدف'),
  'seam.of_target': e('{value} of {target}', '{value} من {target}'),
  'seam.go_to': e('Go to', 'انتقل إلى'),
}
