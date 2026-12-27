/- Projection rules used by src/internal/canonicalize.ts.
   This model starts after recursive value serialization. A present element
   has either a rendered document or no JSON result. A direct function is
   skipped, while a hole aborts the entire array. Object input is in the
   order established by Object.keys(...).sort().

   Check independently with Lean 4.35.0: lean test/Projection.lean
   This does not model JavaScript evaluation, number printing or UTF-16 sorting. -/
namespace CanonicalProjection

inductive Cell where
  | hole
  | callable
  | present (document : Option String)
  deriving DecidableEq

def array : List Cell → Option (List String)
  | [] => some []
  | .hole :: _ => none
  | .callable :: tail => array tail
  | .present doc :: tail => (array tail).map (fun rest => doc.getD "null" :: rest)

def count : List Cell → Nat
  | [] => 0
  | .present _ :: tail => count tail + 1
  | _ :: tail => count tail

/-- Every sparse array fails, and no dense input fails at this projection step. -/
theorem sparse_iff (xs : List Cell) : array xs = none ↔ Cell.hole ∈ xs := by
  induction xs with
  | nil => simp [array]
  | cons x xs ih =>
    cases x with
    | hole => simp [array]
    | callable => simpa [array] using ih
    | present doc =>
      cases h : array xs <;> simp [array, h] at ih ⊢ <;> simp_all

/-- The exact number of output slots does not depend on the number of absent hook results. -/
theorem slots (xs : List Cell) (ys : List String) (h : array xs = some ys) :
    ys.length = count xs := by
  induction xs generalizing ys with
  | nil => simp [array] at h; subst ys; rfl
  | cons x xs ih =>
    cases x with
    | hole => simp [array] at h
    | callable => exact ih ys h
    | present doc =>
      cases he : array xs with
      | none => simp [array, he] at h
      | some rest =>
        simp [array, he] at h
        subst ys
        simp [count, ih rest he]

/-- Successful segments can be assembled without changing order or dropping boundaries. -/
theorem segments (xs zs : List Cell) (a b : List String)
    (ha : array xs = some a) (hb : array zs = some b) :
    array (xs ++ zs) = some (a ++ b) := by
  induction xs generalizing a with
  | nil => simp [array] at ha; subst a; exact hb
  | cons x xs ih =>
    cases x with
    | hole => simp [array] at ha
    | callable => exact ih a ha
    | present doc =>
      cases he : array xs with
      | none => simp [array, he] at ha
      | some rest =>
        simp [array, he] at ha
        subst a
        simp [array, ih rest he]

/-- Inserting an omitted function between two dense segments leaves their output unchanged. -/
theorem skip_function (xs zs : List Cell) (a b : List String)
    (ha : array xs = some a) (hb : array zs = some b) :
    array (xs ++ Cell.callable :: zs) = array (xs ++ zs) := by
  exact (segments xs (Cell.callable :: zs) a b ha hb).trans (segments xs zs a b ha hb).symm

/-- A missing hook result occupies its own position between the retained segments. -/
theorem missing_slot (xs zs : List Cell) (a b : List String)
    (ha : array xs = some a) (hb : array zs = some b) :
    array (xs ++ Cell.present none :: zs) = some (a ++ "null" :: b) := by
  apply segments xs _ a _ ha
  simp [array, hb]

/-- Parsing each rendered slot as present and projecting again is stable. -/
theorem array_replay (docs : List String) :
    array (docs.map fun d => Cell.present (some d)) = some docs := by
  induction docs with
  | nil => rfl
  | cons d ds ih => simp [array, ih]

abbrev Entry := String × Option String

def members : List Entry → List (String × String)
  | [] => []
  | (_, none) :: tail => members tail
  | (key, some doc) :: tail => (key, doc) :: members tail

/-- Object projections compose across arbitrary sorted runs of keys. -/
theorem member_runs (xs ys : List Entry) :
    members (xs ++ ys) = members xs ++ members ys := by
  induction xs with
  | nil => rfl
  | cons entry xs ih =>
    rcases entry with ⟨key, doc⟩
    cases doc <;> simp [members, ih]

/-- An omitted member can be removed anywhere, including either end. -/
theorem omit_member (xs ys : List Entry) (key : String) :
    members (xs ++ (key, none) :: ys) = members (xs ++ ys) := by
  rw [member_runs, member_runs]
  rfl

/-- No member can be introduced, renamed or assigned the wrong value by projection. -/
theorem retained_exactly (xs : List Entry) (k d : String) :
    (k, d) ∈ members xs ↔ (k, some d) ∈ xs := by
  induction xs with
  | nil => simp [members]
  | cons entry xs ih =>
    rcases entry with ⟨key, doc⟩
    cases doc <;> simp [members, ih]

end CanonicalProjection
