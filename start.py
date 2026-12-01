import app
import seed_dataset
from database_viewer import install_viewer

if __name__ == "__main__":
    print("Initializing CampusShare database...")
    app.init_database()

    print("Preparing demonstration dataset...")
    seed_dataset.main()

    install_viewer(
        app.CampusShareHandler,
        app.DB_PATH
    )

    print("Starting CampusShare server...")
    app.run_server()