const original = ["original", "open", "lift"]
const curves = ["lift", "arc", "high", "original"]

function isCurveStudy(params) {
  const eyes = params.get("eyes")
  return params.get("set") === "curves" || eyes === "arc" || eyes === "high"
}

function selectedEyes(params) {
  const eyes = params.get("eyes")
  if (!original.includes(eyes) && !curves.includes(eyes)) return "arc"

  const query = "?eyes=" + eyes + (isCurveStudy(params) ? "&set=curves" : "")
  document.getElementById("other").search = query
  const compare = document.getElementById("compare")
  compare.href = "smile.html" + query
  compare.textContent = "Smiles"
  return eyes
}

export { original, curves, isCurveStudy, selectedEyes }
