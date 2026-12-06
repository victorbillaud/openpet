// The demo server loads a .wgsl file as its text, prepared at startup.
declare module "*.wgsl" {
  const source: string
  export default source
}
