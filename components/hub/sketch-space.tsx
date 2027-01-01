export function SketchSpace({ alt, height }: { alt: string; height: number }) {
  return <div className="study-stage" role="img" aria-label={alt} style={{ height: height + 48 }} />
}
