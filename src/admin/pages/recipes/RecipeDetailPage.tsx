/* /admin/recipes/:productId: the Recipes tab with one item open (deep-linkable). */
import { useParams } from "react-router-dom";
import { RecipesView } from "./RecipesPage";

export default function RecipeDetailPage() {
  const { productId } = useParams();
  return <RecipesView productId={productId} />;
}
