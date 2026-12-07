"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const umzug_1 = __importDefault(require("umzug"));
/**
 * Runs the migrations of graphql-web-hook (the migrations/ folder of the
 * package) that are not applied yet. They are recorded in the
 * gnj_sequelize_meta table. Used by `gwh migrate`.
 */
exports.default = async (models) => {
    const sequelize = models.sequelize; // sequelize is the instance of the db
    const umzugOptions = (path) => ({
        storage: 'sequelize',
        storageOptions: {
            sequelize,
            tableName: 'gnj_sequelize_meta',
        },
        migrations: {
            params: [
                sequelize.getQueryInterface(),
                sequelize.constructor,
                () => {
                    throw new Error('technical|Migration tried to use old style "done" callback. Please upgrade to "umzug" and return a promise instead.');
                },
            ],
            path,
            pattern: /\.js$/,
        },
    });
    // The names of the migration files without their extension, oldest first.
    const migrationFiles = fs_1.default
        .readdirSync(path_1.default.join(__dirname, '/../migrations'))
        .sort()
        .map((f) => path_1.default.basename(f, '.js'));
    const umzug = new umzug_1.default(umzugOptions(path_1.default.join(__dirname, '/../migrations')));
    await umzug.up({
        migrations: migrationFiles,
    });
};
