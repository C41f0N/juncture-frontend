import { useLocation, useNavigate } from "react-router-dom"
import HomePage from "./pages/Home";
import SearchPage from "./pages/Search";
import RepositoriesPage from "./pages/Repositiories";

let headerItems = [
  { name: "Home", path: "/", component: <HomePage /> },
  { name: "Search", path: "/search", component: <SearchPage /> },
  { name: "Repositories", path: "/repositories", component: <RepositoriesPage /> }
]



function App() {

  const location = useLocation();
  const navigate = useNavigate();
  const currentPath = location.pathname;

  return (
    <>
      <div className="bg-black h-screen w-screen flex flex-col items-center">

        <div className="bg-transparent shrink-0 px-6 h-[10%] min-h-20 w-screen flex flex-row justify-between items-center">
          <div onClick={() => navigate("/")} className="text-4xl text-white cursor-pointer">
            Juncture.
          </div>

          <div className="flex-row flex min-w-50 justify-end space-x-2 items-center">
            <div className="flex flex-col items-end cursor-pointer">
              <div className="text text-white">Sarim Ahmed</div>
              <div className="text-xs font-light text-white">View Profile</div>
            </div>

            <img src="https://api.dicebear.com/7.x/avataaars/svg?seed=Me" className="h-10 w-10 rounded-full cursor-pointer bg-amber-100" />
          </div>
        </div>

        {/* Header */}
        <div className="w-screen shrink-0 h-[2.5%] min-h-12 bg-[#1f1f1f] flex flex-row items-center">

          {
            headerItems.map((item) => {
              let active = currentPath === item.path ? "text-white" : "text-gray-400 font-light";



              return (
                <div onClick={() => navigate(item.path)} className={`px-2.5 cursor-pointer text-lg ml-10 ${active}`}>
                  {item.name}
                </div>
              )
            })
          }

        </div>


        {/* Page Content */}
        <div className="h-[85%] overflow-y-hidden w-full">
          {
            headerItems.map((item) => {
              if (currentPath === item.path) {
                return item.component;
              }
            })
          }
        </div>


      </div>


    </>
  )
}

export default App
